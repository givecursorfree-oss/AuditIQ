import { expect, it, vi } from 'vitest';
import { runRecurringScheduler } from '../recurringScheduler.js';

const { schedule, enqueue, existing } = vi.hoisted(() => ({
  schedule: {
    id: 'schedule', createdById: 'owner', clientId: 'client',
    client: { firmId: 'firm' }, engagementTemplateId: 'GST_MONTHLY_RETURNS',
    frequency: 'monthly', triggerDay: 1, triggerTime: '09:00',
    autoCreateStartDate: new Date(2026, 3, 1), isActive: true, autoSendDataRequestLetter: true,
  },
  enqueue: vi.fn(),
  existing: vi.fn(),
}));
vi.mock('../prisma.js', () => ({ default: {
  recurringSchedule: { findMany: async () => [schedule], update: vi.fn() },
  firm: { findMany: async () => [{ id: 'firm', name: 'MKD' }] },
  engagement: {
    findFirst: async () => ({
      id: 'parent', clientId: 'client', client: { name: 'Test', contactEmail: 'client@example.com' },
    }),
    create: async () => ({ id: 'child' }),
  },
  engagementPeriod: { findUnique: existing, create: vi.fn() },
  documentTemplate: { findFirst: async () => ({
    category: 'gstr_monthly_letter', subject: 'GST', body: 'Please send data',
  }) },
} }));
vi.mock('../emailService.js', () => ({ scheduleEmail: enqueue }));
vi.mock('../documentTemplateSeed.js', () => ({ seedDocumentTemplates: async () => {} }));
vi.mock('../engagementTeam.js', () => ({ getEngagementTeam: async () => null }));
vi.mock('../dataRequestSend.js', () => ({
  buildDataRequestTeamCc: async () => ({}),
  withDataRequestMailButtons: (body: string) => body,
}));

it('queues one GST request as the schedule creator only when both switches permit it', async () => {
  const now = new Date(2027, 0, 1, 10);
  schedule.isActive = false;
  expect(await runRecurringScheduler(now)).toEqual({ created: 0, emailsScheduled: 0 });
  schedule.isActive = true;
  existing.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'december' });
  expect(await runRecurringScheduler(now)).toEqual({ created: 1, emailsScheduled: 1 });
  expect(enqueue.mock.calls[0][0]).toMatchObject({
    requestAuthor: { userId: 'owner', firmId: 'firm' },
    to: 'client@example.com', templateKey: 'gstr_monthly_letter',
  });
  expect(await runRecurringScheduler(now)).toEqual({ created: 0, emailsScheduled: 0 });
  schedule.autoSendDataRequestLetter = false;
  expect(await runRecurringScheduler(new Date(2027, 1, 1, 10))).toEqual({ created: 1, emailsScheduled: 0 });
  expect(enqueue).toHaveBeenCalledTimes(1);
});
