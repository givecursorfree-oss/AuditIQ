import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { authenticate, authorize, type AuthRequest } from '../middleware/auth.js';
import prisma from '../lib/prisma.js';
import { normalizeGstin } from '../lib/gstNoticeImport.js';

const router = Router();
router.use(authenticate, authorize('Partner', 'Admin'));

router.get('/:clientId', async (req: AuthRequest, res, next) => {
  try {
    const { firmId, id: operatorId } = req.user!;
    if (!firmId) { res.sendStatus(403); return; }
    const watch = await prisma.gstWatch.findFirst({ where: { firmId, operatorId, clientId: req.params.clientId },
      select: { state: true, heartbeat: true, lastAt: true, nextAt: true, result: true } });
    res.json(watch ?? { state: 'off' });
  } catch (e) { next(e); }
});

router.post('/:clientId/:action', async (req: AuthRequest, res, next) => {
  try {
    const { firmId, id: operatorId } = req.user!;
    const { clientId, action } = req.params;
    if (!req.is('application/json')) { res.sendStatus(415); return; }
    if (!firmId) { res.sendStatus(403); return; }
    if (action === 'start') {
      const client = await prisma.client.findFirst({ where: { firmId, id: clientId, archivedAt: null, isActive: true, status: 'Active' }, select: { gstin: true } });
      const gstin = normalizeGstin(client?.gstin);
      if (!gstin) { res.status(400).json({ error: 'An active client with a valid GSTIN is required.' }); return; }
      const data = { operatorId, firmId, clientId, gstin, generation: randomUUID(), state: 'opening',
        heartbeat: null, lastAt: null, nextAt: null, result: null };
      await prisma.gstWatch.upsert({ where: { operatorId }, create: data, update: data });
    } else if (action === 'stop') {
      await prisma.gstWatch.deleteMany({ where: { operatorId, firmId, clientId } });
    } else if (action === 'check') {
      const changed = await prisma.gstWatch.updateMany({
        where: { operatorId, firmId, clientId, state: { in: ['ready','waiting','format','identity','pagination','login','failed'] },
          heartbeat: { gt: new Date(Date.now()-120000) } },
        data: { state: 'queued', nextAt: new Date() },
      });
      if (!changed.count) { res.status(409).json({ error: 'Wait for the worker or restart the session.' }); return; }
    } else { res.sendStatus(404); return; }
    res.sendStatus(204);
  } catch (e) { next(e); }
});

export default router;
