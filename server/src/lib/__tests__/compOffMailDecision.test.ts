import { expect, it, vi } from 'vitest';
import { COMP_OFF_PENDING } from '../compOffPolicy.js';

const { findFirst, updateMany } = vi.hoisted(() => ({ findFirst: vi.fn(), updateMany: vi.fn() }));
vi.mock('../prisma.js', () => ({ default: { compOffRequest: { findFirst, updateMany } } }));
vi.mock('../emailService.js', () => ({ sendEmail: vi.fn() }));

import { applyCompOffMailDecision } from '../compOffMail.js';

it('rejects a concurrent comp-off decision when the pending row was already claimed', async () => {
  findFirst.mockResolvedValue({ id: 'request', status: COMP_OFF_PENDING, assignedManagerId: 'manager' });
  updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
  const request = { requestId: 'request', actorId: 'manager', actorRole: 'Manager', actorFirmId: 'firm' };
  const results = await Promise.all([
    applyCompOffMailDecision({ ...request, action: 'approve' }),
    applyCompOffMailDecision({ ...request, action: 'reject' }),
  ]);

  expect(results).toContainEqual({ ok: true });
  expect(results).toContainEqual(expect.objectContaining({ ok: false, conflict: true }));
  expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({
    where: { id: 'request', firmId: 'firm', status: COMP_OFF_PENDING, assignedManagerId: 'manager' },
  }));
});
