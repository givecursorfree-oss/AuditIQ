import express, { Router } from 'express';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import prisma from '../lib/prisma.js';
import { authorize, type AuthRequest } from '../middleware/auth.js';

// Private add-on, mounted read-only outside the repository. One dedicated data directory per firm.
const router = Router();
const root = path.resolve(process.env.OFFICE_MODULE_DIR || 'private-office');
const firmId = process.env.OFFICE_FIRM_ID;
const allowed = new Set((process.env.OFFICE_STAFF_IDS || '').split(',').map(x => x.trim()).filter(Boolean));

router.use(authorize('Admin','Partner','Manager','Staff'));
router.use((req: AuthRequest, res, next) => {
  if (!firmId || !process.env.MKD_DATA || req.user?.firmId !== firmId || !allowed.has(req.user.id)) {
    res.sendStatus(403);
    return;
  }
  if (req.method === 'POST' && req.get('X-Office-Request') !== '1') {
    res.sendStatus(403);
    return;
  }
  res.set('Cache-Control','private, no-store');
  res.set('Content-Security-Policy', "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; connect-src 'self' blob: data:; img-src 'self' data: blob:; font-src 'self' data:; base-uri 'none'; frame-ancestors 'none'");
  next();
});
router.use('/app', express.static(path.join(root, 'dist'), { cacheControl: false, redirect: false }));
router.use(async (req: AuthRequest, res, next) => {
  try {
    const staff = await prisma.user.findFirst({ where: { id: req.user!.id, firmId, isActive: true },
      select: { id: true, email: true, firstName: true, lastName: true, role: true } });
    if (!staff || staff.role !== req.user!.role) { res.sendStatus(403); return; }
    const adapter = await import(pathToFileURL(path.join(root, 'server/adapter.mjs')).href);
    await adapter.handle(req, res, staff, firmId, () => prisma.client.findMany({
      where: { firmId, archivedAt: null, isActive: true },
      select: { id: true, name: true, pan: true, cin: true, gstin: true, address: true, city: true },
    }));
  } catch (error) { next(error); }
});
export default router;
