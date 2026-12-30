import { expect, it, vi } from 'vitest';
import { resolveMailSender } from '../mailSender.js';

const lookup = vi.hoisted(() => vi.fn());
vi.mock('../prisma.js', () => ({ default: { user: { findFirst: lookup } } }));
const relay = { SMTP_PORT: 587, SMTP_HOST: 'smtp-relay.gmail.com', SMTP_FROM: 'AuditIQ <auditiq@mkdandeker.com>' };
const actor = { userId: 'staff', firmId: 'firm' };

it('uses MKD Updates for unrelated automation', async () => {
  expect(await resolveMailSender(relay)).toBe('MKD Updates <updates@mkdandeker.com>');
});
it('blocks data requests through a shared Gmail login', async () => {
  await expect(resolveMailSender({ SMTP_HOST: 'smtp.gmail.com', SMTP_FROM: 'sender@gmail.com' },
    actor, 'gstr_monthly_letter')).rejects.toThrow(/relay/);
});
it('blocks queued requests missing an author', async () => {
  await expect(resolveMailSender(relay, undefined, 'data_request')).rejects.toThrow(/staff sender/);
});
it('validates the author but sends GST letters from MKD Updates', async () => {
  lookup.mockResolvedValueOnce({ email: 'owner@mkdandeker.com' });
  await expect(resolveMailSender(relay, actor, 'gstr_monthly_letter')).resolves.toBe('MKD Updates <updates@mkdandeker.com>');
});
it('resolves a request to the active employee in the same firm', async () => {
  lookup.mockResolvedValueOnce({ email: 'Staff@mkdandeker.com' });
  expect(await resolveMailSender(relay, actor)).toBe('MKD Updates <updates@mkdandeker.com>');
  expect(lookup).toHaveBeenCalledWith(expect.objectContaining({
    where: { id: 'staff', firmId: 'firm', isActive: true, role: { not: 'Client' } },
  }));
});
it.each([null, {email:'other@gmail.com'}, {email:'x@sub.mkdandeker.com'}])('rejects invalid employees %j', async row => {
  lookup.mockResolvedValueOnce(row);
  await expect(resolveMailSender(relay, actor)).rejects.toThrow();
});
it('does not impersonate staff through an ordinary Gmail mailbox', async () => {
  const env = { SMTP_HOST: 'smtp.gmail.com', SMTP_FROM: 'sender@gmail.com' };
  lookup.mockResolvedValueOnce({ email: 'staff@mkdandeker.com' });
  expect(await resolveMailSender(env, actor)).toBe('MKD Updates <updates@mkdandeker.com>');
});
