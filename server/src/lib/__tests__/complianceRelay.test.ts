import { expect, it, vi } from 'vitest';
import { processEmailOutbox, sendEmail, verifySmtp } from '../emailService.js';

const setup = vi.hoisted(() => {
  const env = {
    SMTP_HOST: 'smtp-relay.gmail.com', SMTP_PORT: 587, SMTP_USER: 'auditiq@mkdandeker.com',
    SMTP_FROM: 'AuditIQ <auditiq@mkdandeker.com>', SMTP_PASSWORD: 'test-only',
    NODE_ENV: 'production',
  };
  const shared = vi.fn().mockResolvedValue({});
  const relay = vi.fn().mockResolvedValue({});
  const createTransport = vi.fn(({ host }) => ({
    sendMail: host === 'smtp-relay.gmail.com' ? relay : shared,
    verify: async () => true,
  }));
  return { env, shared, relay, createTransport };
});
vi.mock('nodemailer', () => ({ createTransport: setup.createTransport }));
vi.mock('../env.js', () => ({ getEnv: () => setup.env }));
vi.mock('../logger.js', () => ({ default: { error: vi.fn(), warn: vi.fn() } }));
vi.mock('../prisma.js', () => ({ default: {
  emailOutbox: {
    updateMany: async () => ({ count: 1 }), update: vi.fn(), findMany: async () => [{ id: '1' }],
    findUnique: async () => ({
      id: '1', calendarIssueId: 'issue', templateKey: 'compliance-request', clientId: 'client',
      toAddress: 'client@example.test', subject: 'Records requested', body: 'Please upload',
      attempts: 1, maxAttempts: 5,
    }),
  },
  calendarIssue: { findUniqueOrThrow: async () => ({
    firmId: 'firm', requestDate: '2027-01-07', mailing: { enabled: true },
  }) },
  client: { findFirst: async () => ({ contactEmail: 'client@example.test', portalUsers: [] }) },
  commsLog: { create: async () => ({ id: 'log' }) },
  emailThreadMessage: { upsert: async () => ({}) },
} }));

const deliver = () => processEmailOutbox(1, new Date('2027-01-07T04:00:00Z'), true);
const ordinary = { to: 'staff@example.test', subject: 'Welcome', body: 'Welcome' };

it('uses only MKD Updates for ordinary and scheduled mail without sharing credentials', async () => {
  await sendEmail(ordinary);
  expect((await deliver()).sent).toBe(1);
  await sendEmail(ordinary);
  expect(setup.createTransport).toHaveBeenCalledTimes(1);
  expect(setup.createTransport).toHaveBeenCalledWith(expect.objectContaining({
    host: 'smtp-relay.gmail.com', port: 587, secure: false, requireTLS: true, auth: undefined,
  }));
  expect(setup.relay).toHaveBeenCalledTimes(3);
  for (const [message] of setup.relay.mock.calls) {
    expect(message.from).toBe('MKD Updates <updates@mkdandeker.com>');
  }
  expect(setup.shared).not.toHaveBeenCalled();
});

it('retries a failed relay without falling back to AuditIQ', async () => {
  setup.shared.mockClear();
  setup.relay.mockRejectedValueOnce(new Error('Relay denied'));
  expect((await deliver()).retried).toBe(1);
  expect(setup.shared).not.toHaveBeenCalled();
});

it('blocks a template-only request and disabled relay delivery', async () => {
  setup.shared.mockClear();
  setup.relay.mockClear();
  await expect(sendEmail({ ...ordinary, templateKey: 'compliance-request' })).rejects.toThrow(/scheduled/);
  setup.env.SMTP_HOST = 'smtp.gmail.com';
  try {
    await expect(verifySmtp()).rejects.toThrow(/not configured/);
    await expect(sendEmail(ordinary)).rejects.toThrow(/not configured/);
    expect((await deliver()).sent).toBe(0);
    expect(setup.shared).not.toHaveBeenCalled();
    expect(setup.relay).not.toHaveBeenCalled();
  } finally { setup.env.SMTP_HOST = 'smtp-relay.gmail.com'; }
});
