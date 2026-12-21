import { expect, it, vi } from 'vitest';
import { resolveMailSender } from '../mailSender.js';

const lookup = vi.hoisted(() => vi.fn());
vi.mock('../prisma.js', () => ({ default: { user: { findFirst: lookup } } }));
const relay = { SMTP_HOST: 'smtp-relay.gmail.com', SMTP_FROM: 'AuditIQ <auditiq@mkdandeker.com>' };
const actor = { userId: 'staff', firmId: 'firm' };

it('uses the shared sender for automation', async () => {
  expect(await resolveMailSender(relay)).toBe(relay.SMTP_FROM);
});
it('resolves a request to the active employee in the same firm', async () => {
  lookup.mockResolvedValueOnce({ email: 'Staff@mkdandeker.com' });
  expect(await resolveMailSender(relay, actor)).toBe('staff@mkdandeker.com');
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
  expect(await resolveMailSender(env, actor)).toBe(env.SMTP_FROM);
});
