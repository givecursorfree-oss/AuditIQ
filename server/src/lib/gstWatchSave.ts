import type { GstWatch } from '@prisma/client';
import prisma from './prisma.js';
import { normalizeGstin } from './gstNoticeImport.js';
import type { WatchRow } from './gstWatchScan.js';

export function differs(existing: object, patch: WatchRow['patch']) {
  return Object.entries(patch).some(([k, v]) => {
    const current = Reflect.get(existing, k);
    return v instanceof Date ? current?.getTime() !== v.getTime() : current !== v;
  });
}

export const interval = 30 * 60_000;

export async function finishCheck(w: GstWatch, state: string, rows: WatchRow[] = []) {
  const now = new Date();
  return prisma.$transaction(async tx => {
    const ok = state === 'waiting';
    const claim = await tx.gstWatch.updateMany({
      where: { operatorId: w.operatorId, generation: w.generation, state: 'running' },
      data: { state, heartbeat: now, nextAt: ok ? new Date(now.getTime()+interval) : null },
    });
    if (!claim.count) return;
    const operator = await tx.user.findFirst({ where: { id: w.operatorId, firmId: w.firmId, isActive: true,
      role: { in: ['Admin','Partner'] } }, select: { email: true } });
    const client = await tx.client.findFirst({ where: { id: w.clientId, firmId: w.firmId, archivedAt: null,
      isActive: true, status: 'Active' }, select: { gstin: true } });
    if (!operator || normalizeGstin(client?.gstin) !== w.gstin) throw new Error('Watch no longer authorised');
    let created = 0, updated = 0;
    for (const { noticeOrderId, patch } of rows) {
      const existing = await tx.clientGstNotice.findUnique({
        where: { clientId_noticeOrderId: { clientId: w.clientId, noticeOrderId } },
      });
      if (!existing) {
        await tx.clientGstNotice.create({ data: { ...patch, clientId: w.clientId, firmId: w.firmId,
          noticeOrderId, lastImportedAt: now, viewState: 'New' } });
        created++;
      } else if (existing.firmId !== w.firmId) throw new Error('Invalid scope');
      else if (differs(existing, patch)) {
        const change = await tx.clientGstNotice.updateMany({
          where: { id: existing.id, version: existing.version, firmId: w.firmId },
          data: { ...patch, lastImportedAt: now, viewState: existing.viewState === 'Seen' ? 'Updated' : existing.viewState,
            version: { increment: 1 } },
        });
        if (!change.count) throw new Error('Concurrent edit');
        updated++;
      }
    }
    const summary = rows.length + ' read, ' + created + ' new, ' + updated + ' updated';
    if (ok) await tx.gstWatch.update({ where: { operatorId: w.operatorId }, data: { lastAt: now, result: summary } });
    if (!ok || created || updated) {
      const message = ok ? 'GST notice check completed. ' + summary + '.' :
        'Scheduled GST checks are paused. Review the session and sign in again if requested.';
      await tx.emailOutbox.createMany({ data: [{
        toAddress: operator.email, scheduledAt: now, templateKey: 'gst-watch',
        subject: ok ? 'GST notices changed' : 'GST notice checks paused',
        body: '<div style="color:#000;font:15px/1.6 Arial,sans-serif"><p>' + message +
          '</p><p>Open Notices in AuditIQ and select the client with GSTIN ending in ' +
          w.gstin.slice(-4) + '.</p><p>MKD Updates</p></div>',
      }] });
    }
  }, { timeout: 45000 });
}
