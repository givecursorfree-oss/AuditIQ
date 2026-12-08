import { Router, type Request, type Response } from 'express';
import { authenticate, requireStaff, type AuthRequest } from '../middleware/auth.js';
import prisma from '../lib/prisma.js';
import { getEnv } from '../lib/env.js';
import logger from '../lib/logger.js';
import { verifyLeaveMailToken } from '../lib/leaveMailAction.js';
import { applyCompOffMailDecision, verifyCompOffMailToken } from '../lib/compOffMail.js';
import {
  applyLeaveDecision,
  canManagerApproveLeave,
  resolveEmailApproveStatus,
} from '../lib/leaveDecision.js';

const router = Router();

router.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  res.set('Referrer-Policy', 'no-referrer');
  next();
});

function requestPage(tab: 'inbox' | 'compoff', query: Record<string, string>): string {
  const base = getEnv().CLIENT_URL.replace(/\/$/, '');
  return `${base}/leave-stipend?${new URLSearchParams({ tab, ...query })}`;
}

function htmlPage(title: string, content: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title></head><body style="font-family:sans-serif;max-width:32rem;margin:3rem auto;padding:0 1rem"><h1>${title}</h1>${content}</body></html>`;
}

function invalidLink(res: Response): void {
  res.status(400).type('html').send(htmlPage('Link expired', '<p>Open the request in AuditIQ.</p>'));
}

function showConfirmation(
  res: Response,
  token: string,
  action: 'approve' | 'reject',
  path: '/action' | '/comp-off',
  requestUrl: string
): void {
  // The signed JWT is embedded in an HTML attribute.
  if (!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) {
    invalidLink(res);
    return;
  }
  const verb = action === 'approve' ? 'Approve' : 'Reject';
  const requestType = path === '/action' ? 'leave' : 'comp-off';
  const openUrl = requestUrl.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  res.type('html').send(htmlPage(`${verb} ${requestType} request?`, `
    <form method="post" action="/api/leave-mail${path}">
      <input type="hidden" name="token" value="${token}">
      <button type="submit">${verb} request</button>
    </form>
    <p><a href="${openUrl}">Open request in AuditIQ</a></p>
  `));
}

router.get('/action', (req: Request, res: Response) => {
  const token = String(req.query.token ?? '');
  const payload = verifyLeaveMailToken(token);
  if (!payload) return invalidLink(res);
  const url = requestPage('inbox', { leaveId: payload.leaveId });
  if (payload.action === 'open') {
    res.redirect(302, url);
    return;
  }
  showConfirmation(res, token, payload.action, '/action', url);
});

router.get('/comp-off', (req: Request, res: Response) => {
  const token = String(req.query.token ?? '');
  const payload = verifyCompOffMailToken(token);
  if (!payload) return invalidLink(res);
  const url = requestPage('compoff', { compOffId: payload.requestId });
  if (payload.action === 'open') {
    res.redirect(302, url);
    return;
  }
  showConfirmation(res, token, payload.action, '/comp-off', url);
});

router.post('/comp-off', authenticate, requireStaff, async (req: AuthRequest, res: Response) => {
  try {
    const payload = verifyCompOffMailToken(String(req.body?.token ?? ''));
    if (!payload || payload.action === 'open') return invalidLink(res);
    const actor = req.user!;
    if (payload.userId !== actor.id) {
      res.status(403).type('html').send(htmlPage('Account mismatch', '<p>Sign in as the intended recipient.</p>'));
      return;
    }

    const result = await applyCompOffMailDecision({
      requestId: payload.requestId,
      actorId: actor.id,
      actorRole: actor.role,
      actorFirmId: actor.firmId,
      action: payload.action,
    });
    if (!result.ok && result.conflict) {
      res.status(409).type('html').send(htmlPage('Comp-off request changed', '<p>Open AuditIQ to review its current status.</p>'));
      return;
    }
    const feedback: Record<string, string> = result.ok
      ? { mailDone: payload.action === 'approve' ? 'comp-off-approved' : 'comp-off-rejected' }
      : { mailError: 'comp-off-failed' };
    res.redirect(303, requestPage('compoff', { compOffId: payload.requestId, ...feedback }));
  } catch {
    logger.error('Comp-off mail action error');
    res.status(500).type('html').send(htmlPage('Could not process this comp-off request', '<p>Try again from AuditIQ.</p>'));
  }
});

router.post('/action', (req: AuthRequest, res, next) => {
  const payload = verifyLeaveMailToken(String(req.body?.token ?? ''));
  if (!payload || payload.action === 'open') return invalidLink(res);
  // Approval links grant only this decision. Rejection still requires a portal session.
  if (payload.action === 'reject') return authenticate(req, res, next);
  next();
}, async (req: AuthRequest, res: Response) => {
  try {
    const payload = verifyLeaveMailToken(String(req.body?.token ?? ''));
    if (!payload || payload.action === 'open') return invalidLink(res);
    const actor = payload.action === 'approve'
      ? await prisma.user.findUnique({
        where: { id: payload.userId },
        select: { id: true, email: true, role: true, firmId: true, isActive: true, mustChangePassword: true },
      })
      : req.user;
    if (!actor || ('isActive' in actor && !actor.isActive) || !actor.firmId || actor.mustChangePassword) {
      res.status(403).type('html').send(htmlPage('Approval unavailable', '<p>Open AuditIQ to check your account and review the request.</p>'));
      return;
    }
    if (payload.userId !== actor.id) {
      res.status(403).type('html').send(htmlPage('Account mismatch', '<p>Sign in as the intended recipient.</p>'));
      return;
    }

    const target = { leaveId: payload.leaveId };
    if (!canManagerApproveLeave(actor.role)) {
      res.status(403).type('html').send(htmlPage('Permission required', '<p>This account cannot decide leave requests.</p>'));
      return;
    }
    const leave = await prisma.leaveRequest.findUnique({
      where: { id: payload.leaveId },
      select: { status: true },
    });
    if (!leave) {
      res.status(404).type('html').send(htmlPage('Request unavailable', '<p>This leave request no longer exists.</p>'));
      return;
    }
    const status = payload.action === 'approve'
      ? resolveEmailApproveStatus(actor.role, leave.status, actor.email)
      : 'Rejected';
    if (!status) {
      res.status(409).type('html').send(htmlPage('Approval unavailable', '<p>This request may already have been decided or may be awaiting final sanction. Open AuditIQ to review its status.</p>'));
      return;
    }

    const result = await applyLeaveDecision({
      leaveId: payload.leaveId,
      actorId: actor.id,
      actorRole: actor.role,
      actorFirmId: actor.firmId,
      actorEmail: actor.email,
      status,
    });
    if (!result.ok) {
      if (result.status === 409) {
        res.status(409).type('html').send(htmlPage('Leave request changed', '<p>Open AuditIQ to review its current status.</p>'));
        return;
      }
      if (payload.action === 'approve') {
        res.status(result.status).type('html').send(htmlPage('Approval unavailable', '<p>Open AuditIQ to review the request.</p>'));
      } else {
        res.redirect(303, requestPage('inbox', { ...target, mailError: 'action-failed' }));
      }
      return;
    }
    if (status === 'Rejected') {
      res.redirect(303, requestPage('inbox', { ...target, mailDone: 'rejected' }));
      return;
    }
    const message = status === 'Approved'
      ? '<p>Final leave approval has been recorded.</p>'
      : '<p>Your approval has been recorded. The request is awaiting final sanction.</p>';
    res.type('html').send(htmlPage('Leave approved', message));
  } catch {
    logger.error('Leave mail action error');
    res.status(500).type('html').send(htmlPage('Could not process this leave request', '<p>Try again from AuditIQ.</p>'));
  }
});

export default router;
