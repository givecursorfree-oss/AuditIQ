import { updatesRelayConfigured } from '../lib/mailSender.js';
import { Router } from 'express';
import { z } from 'zod';
import { authorize, type AuthRequest } from '../middleware/auth.js';
import { calendarRecipients, calendarSender, indiaClock, requestEmail,
  requestRules, requestsForMonth, parseCalendarRules } from '../lib/calendarMailing.js';
import prisma from '../lib/prisma.js';
import { getEnv } from '../lib/env.js';

const router = Router();
router.use(authorize('Partner', 'Admin'));
router.use((req: AuthRequest, res, next) => {
  if (!req.user?.firmId) { res.status(403).json({ error: 'Firm context required' }); return; }
  res.locals.firmId = req.user.firmId;
  next();
});

const rules = z.string().trim().min(1).max(12000).superRefine((value, ctx) => {
  try { parseCalendarRules(value); }
  catch (e) { ctx.addIssue({ code: 'custom', message: (e as Error).message }); }
});

router.get('/', async (_req, res, next) => {
  try {
    const firmId = res.locals.firmId as string;
    const [settings, recipients, latest] = await Promise.all([
      prisma.calendarMailing.findUnique({ where: { firmId } }),
      calendarRecipients(firmId),
      prisma.calendarIssue.findFirst({ where: { firmId, document: null }, orderBy: { requestDate: 'desc' }, select: { id: true, requestDate: true } }),
    ]);
    const counts = latest ? await prisma.emailOutbox.groupBy({
      by: ['status'], where: { calendarIssueId: latest.id }, _count: true,
    }) : [];
    res.json({
      rules: requestRules(settings?.rules), enabled: settings?.enabled ?? false,
      sender: calendarSender, recipientCount: recipients.size, smtpConfigured: updatesRelayConfigured(getEnv()),
      today: indiaClock(new Date()).date, lastDate: latest?.requestDate, counts,
    });
  } catch (error) { next(error); }
});

router.put('/', async (req: AuthRequest, res, next) => {
  try {
    const result = z.object({ enabled: z.boolean(), rules }).safeParse(req.body);
    if (!result.success) { res.status(400).json({ error: result.error.issues[0].message }); return; }
    const firmId = res.locals.firmId as string;
    const data = { ...result.data, updatedBy: req.user!.id };
    if (data.enabled && !updatesRelayConfigured(getEnv())) {
      res.status(400).json({ error: 'Enable the MKD Updates relay before scheduling requests.' }); return;
    }
    await prisma.$transaction(async tx => {
      await tx.calendarMailing.upsert({ where: { firmId }, create: { firmId, ...data }, update: data });
      if (!data.enabled) await tx.emailOutbox.updateMany({
        where: { calendarIssue: { firmId }, status: 'scheduled' }, data: { status: 'cancelled' },
      });
    });
    res.json({ enabled: data.enabled });
  } catch (error) { next(error); }
});

router.post('/preview', async (req, res, next) => {
  try {
    const result = z.object({ rules, month: z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/) }).safeParse(req.body);
    if (!result.success) { res.status(400).json({ error: result.error.issues[0].message }); return; }
    const rows = requestsForMonth(result.data.month, result.data.rules);
    res.json(rows.map(row => ({ date: row.date, label: row.label, ...requestEmail(row) })));
  } catch (error) { next(error); }
});

export default router;
