import crypto from 'crypto';
import { Router, Response, Request } from 'express';
import { z } from 'zod';
import prisma from '../lib/prisma.js';
import { authenticate, authorize, requirePermission, AuthRequest } from '../middleware/auth.js';
import { portalSyncService, type PortalCredentials } from '../lib/portalSync.js';
import { loadPortalCredentials, normalizePortalKind } from '../lib/portalCredentials.js';
import { openVaultTab } from '../lib/openVaultTab.js';
import { solveGstCaptcha } from '../lib/paddleOcr.js';
import logger from '../lib/logger.js';

const router = Router();
router.use(authenticate);

const loginSchema = z.object({
  portal: z.enum(['GST', 'Income_Tax', 'TRACES']),
  clientId: z.string(),
  vaultEntryId: z.string().optional(),
  interactive: z.boolean().optional(),
});

async function resolveCredentials(firmId: string, body: z.infer<typeof loginSchema>): Promise<PortalCredentials | null> {
  const client = await prisma.client.findFirst({ where: { id: body.clientId, firmId }, select: { id: true } });
  if (!client) return null;
  if (!body.vaultEntryId) return loadPortalCredentials(firmId, body.clientId, body.portal);
  const entry = await prisma.passwordVaultEntry.findFirst({
    where: { id: body.vaultEntryId, clientId: body.clientId, client: { firmId } },
    include: { client: { select: { gstin: true, pan: true } } },
  });
  if (!entry || normalizePortalKind(entry.portalName) !== body.portal) return null;
  const { decryptSecret } = await import('../lib/vaultCrypto.js');
  return {
    portal: body.portal,
    clientId: body.clientId,
    username: entry.username,
    password: decryptSecret(entry.passwordEnc),
    gstin: entry.client.gstin ?? undefined,
    pan: entry.client.pan ?? undefined,
    vaultEntryId: entry.id,
  };
}

function logVaultAccess(entryId: string | undefined, userId: string, action: string) {
  if (!entryId) return;
  void prisma.vaultAccessLog.create({ data: { entryId, userId, action } }).catch((err) => {
    logger.warn('Vault audit log skipped for portal login', { error: (err as Error).message });
  });
}

/** POST /api/portals/login — Playwright auto-login using vault credentials */
router.post('/login', authorize('Partner', 'Admin', 'Manager'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const body = loginSchema.parse(req.body);
    const credentials = await resolveCredentials(req.user!.firmId!, body);
    if (!credentials) {
      res.status(404).json({ error: 'No vault credentials found for this client and portal' });
      return;
    }

    if (body.interactive && body.portal !== 'TRACES') {
      if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '') ||
          !['localhost', '127.0.0.1', '::1', '[::1]'].includes(req.hostname)) {
        res.status(403).json({ error: 'Interactive Playwright requires a local API.' });
        return;
      }
      logVaultAccess(credentials.vaultEntryId, req.user!.id, 'portal_auto_login');
      res.json(await openVaultTab(credentials));
      return;
    }
    const result = await portalSyncService.autoLogin(body.portal, credentials);

    if (credentials.vaultEntryId && result.status === 'logged_in') {
      await prisma.passwordVaultEntry.update({
        where: { id: credentials.vaultEntryId },
        data: { lastSyncedAt: new Date() },
      }).catch(() => undefined);
      logVaultAccess(credentials.vaultEntryId, req.user!.id, 'portal_auto_login');
    }

    res.json(result);
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: 'Validation failed', details: err.errors });
      return;
    }
    logger.error('Portal login error', { error: (err as Error).message });
    res.status(500).json({ error: 'Portal login failed' });
  }
});

// ponytail: in-memory one-time tokens — correct for a single API container; move to Redis/DB if the API is scaled out.
const HANDOFF_TTL_MS = 5 * 60_000;
const HANDOFF_MAX_CAPTCHAS = 40;
const loginUrls = {
  "GST": "https://services.gst.gov.in/services/login",
  "Income_Tax": "https://eportal.incometax.gov.in/iec/foservices/#/login",
  "MCA": "https://www.mca.gov.in/content/mca/global/en/foportal/fologin.html",
  "EPF": "https://unifiedportal-emp.epfindia.gov.in/epfo/",
  "TRACES": "https://www.tdscpc.gov.in/app/login.xhtml"
};
const handoffs = new Map<string, { portal: keyof typeof loginUrls; username: string; password: string; expires: number; redeemed: boolean; captchas: number }>();

function liveHandoff(token: unknown) {
  const h = typeof token === 'string' ? handoffs.get(token) : undefined;
  if (h && h.expires > Date.now()) return h;
  if (h) handoffs.delete(token as string);
  return undefined;
}

/** POST /api/portals/handoff — one-time token so the AuditIQ browser extension can log in to GST in the user's own tab */
router.post('/handoff', authorize('Partner', 'Admin', 'Manager'), requirePermission('vault', 'view'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const body = loginSchema.extend({
      portal: z.enum(['GST', 'Income_Tax', 'TRACES', 'MCA', 'EPF']),
      vaultEntryId: z.string().min(1),
    }).parse(req.body);
    const entry = await prisma.passwordVaultEntry.findFirst({
      where: { id: body.vaultEntryId, clientId: body.clientId, client: { firmId: req.user!.firmId! } },
    });
    const kind = entry && (normalizePortalKind(entry.portalName) ?? entry.portalName);
    if (!entry || kind !== body.portal) {
      res.status(404).json({ error: 'No vault credentials found for this client and portal' });
      return;
    }
    const { decryptSecret } = await import('../lib/vaultCrypto.js');
    const credentials = { username: entry.username, password: decryptSecret(entry.passwordEnc), vaultEntryId: entry.id };
    for (const [t, h] of handoffs) if (h.expires <= Date.now()) handoffs.delete(t);
    const token = crypto.randomBytes(32).toString('base64url');
    handoffs.set(token, {
      portal: body.portal, username: credentials.username, password: credentials.password,
      expires: Date.now() + HANDOFF_TTL_MS, redeemed: false, captchas: 0,
    });
    logVaultAccess(credentials.vaultEntryId, req.user!.id, 'portal_extension_login');
    res.set('Cache-Control', 'no-store').json({ token, loginUrl: loginUrls[body.portal] });
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: 'Validation failed', details: err.errors });
      return;
    }
    logger.error('Portal handoff error', { error: (err as Error).message });
    res.status(500).json({ error: 'Portal login failed' });
  }
});

export default router;

/** Token-authenticated endpoints called by the AuditIQ browser extension (no session cookie). */
export const portalHandoffRouter = Router();

portalHandoffRouter.post('/redeem', (req: Request, res: Response): void => {
  const h = liveHandoff(req.body?.token);
  if (!h || h.redeemed || h.portal !== (req.body?.portal ?? 'GST')) {
    res.status(404).json({ error: 'Portal login link expired. Click auto-login again.' });
    return;
  }
  h.redeemed = true;
  handoffs.delete(req.body.token);
  res.set('Cache-Control', 'no-store').json({ username: h.username, password: h.password });
});

portalHandoffRouter.post('/captcha', async (req: Request, res: Response): Promise<void> => {
  const h = liveHandoff(req.body?.token);
  const image = req.body?.image;
  if (!h || typeof image !== 'string' || image.length > 200_000 || ++h.captchas > HANDOFF_MAX_CAPTCHAS) {
    res.status(404).json({ error: 'Portal login link expired. Click auto-login again.' });
    return;
  }
  const text = await solveGstCaptcha(Buffer.from(image.replace(/^data:image\/\w+;base64,/, ''), 'base64'));
  res.json({ text: text ?? '' });
});
