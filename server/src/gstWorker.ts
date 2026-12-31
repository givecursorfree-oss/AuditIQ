import { chromium, type Browser, type Page } from 'playwright';
import prisma from './lib/prisma.js';
import { normalizeGstin } from './lib/gstNoticeImport.js';
import { readDashboard, ScanStopped } from './lib/gstWatchScan.js';
import { finishCheck } from './lib/gstWatchSave.js';

const email = process.env.GST_OPERATOR_EMAIL?.trim();
if (!email || !process.env.DISPLAY) throw new Error('A dedicated display and operator are required');
let browser: Browser | undefined;
let page: Page | undefined;
let active = '';

async function close() {
  await browser?.close().catch(() => {});
  browser = undefined;
  page = undefined;
  active = '';
}

async function tick() {
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, firmId: true, isActive: true, role: true } });
  if (!user?.firmId || !user.isActive || !['Admin','Partner'].includes(user.role)) return close();
  const w = await prisma.gstWatch.findUnique({ where: { operatorId: user.id } });
  if (!w || w.firmId !== user.firmId) return close();
  const where = { operatorId: user.id, generation: w.generation, state: w.state };
  const client = await prisma.client.findFirst({ where: { id: w.clientId, firmId: w.firmId, isActive: true,
    archivedAt: null, status: 'Active' }, select: { gstin: true } });
  if (normalizeGstin(client?.gstin) !== w.gstin) {
    await prisma.gstWatch.deleteMany({ where });
    return close();
  }
  const now = new Date();
  if (active !== w.generation) {
    await close();
    if (w.state !== 'opening' && w.heartbeat && +now - +w.heartbeat < 120000) return;
    const lock = await prisma.gstWatch.updateMany({ where: { ...where, heartbeat: w.heartbeat },
      data: { state: 'running', heartbeat: now } });
    if (!lock.count) return;
    active = w.generation;
    try {
      browser = await chromium.launch({ headless: false, executablePath: process.env.PORTAL_CHROMIUM_PATH || undefined,
        env: { DISPLAY: process.env.DISPLAY!, HOME: process.env.HOME || '/tmp', PATH: process.env.PATH || '/usr/bin:/bin' } });
      page = await browser.newPage({ acceptDownloads: false, viewport: { width: 1280, height: 800 } });
      await page.goto('https://services.gst.gov.in/services/login', { waitUntil: 'domcontentloaded', timeout: 45000 });
      if (w.state === 'opening') {
        await prisma.gstWatch.updateMany({ where: { ...where, state: 'running' }, data: { state: 'ready' } });
      } else await finishCheck(w, 'login');
    } catch {
      if (w.state !== 'failed') await finishCheck(w, 'failed');
      else await prisma.gstWatch.updateMany({ where: { ...where, state: 'running' }, data: { state: 'failed' } });
      await close();
      active = w.generation;
    }
    return;
  }
  const lost = !page || page.isClosed() || !browser?.isConnected();
  const due = w.state === 'queued' || (w.state === 'waiting' && w.nextAt && w.nextAt <= now);
  const run = due || (lost && !['failed','login'].includes(w.state)) || w.state === 'running';
  const claim = await prisma.gstWatch.updateMany({ where, data: { heartbeat: now, ...(run ? { state: 'running' } : {}) } });
  if (!claim.count || !run) return;
  try {
    if (lost || !page || w.state === 'running') throw new ScanStopped('login');
    if (w.state === 'waiting') {
      if (!['https://services.gst.gov.in','https://return.gst.gov.in'].includes(new URL(page.url()).origin))
        throw new ScanStopped('login');
      await page.reload({ waitUntil: 'domcontentloaded', timeout: 35000 });
      await page.waitForTimeout(3500);
    }
    const rows = await readDashboard(page, w.gstin);
    await finishCheck(w, 'waiting', rows);
  } catch (e) {
    await finishCheck(w, e instanceof ScanStopped ? e.message : 'failed');
  }
}

async function shutdown() {
  await close();
  await prisma.$disconnect();
  process.exit(0);
}
process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
async function poll() {
  try { await tick(); }
  catch { console.error('GST worker unavailable. Check database connectivity and permissions.'); await close(); }
  setTimeout(poll, 10000);
}
void poll();
