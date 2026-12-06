import { beforeEach, describe, expect, it, vi } from 'vitest';

const { findLeave, findApplicant, claim, balance, notify, transaction } = vi.hoisted(() => ({
  findLeave: vi.fn(),
  findApplicant: vi.fn(),
  claim: vi.fn(),
  balance: vi.fn(),
  notify: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock('../prisma.js', () => ({
  default: {
    leaveRequest: { findUnique: findLeave },
    user: { findUnique: findApplicant },
    $transaction: transaction,
  },
}));
vi.mock('../leaveNotify.js', () => ({ isFinalLeaveApproverEmail: () => true }));

import { applyLeaveDecision } from '../leaveDecision.js';

const decide = () => applyLeaveDecision({
  leaveId: 'leave', actorId: 'reviewer', actorRole: 'Partner', actorFirmId: 'firm', status: 'Approved',
});

describe('leave decision transaction', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    findLeave.mockResolvedValue({ id: 'leave', userId: 'applicant', status: 'Pending', type: 'Exam', days: 1.5 });
    findApplicant.mockResolvedValue({ id: 'applicant', firmId: 'firm' });
    transaction.mockImplementation((fn) => fn({
      leaveRequest: { updateMany: claim },
      articleshipRecord: { updateMany: balance },
      notification: { create: notify },
    }));
  });

  it('allows only the winning reviewer to increment the balance and notify', async () => {
    claim.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    const results = await Promise.all([decide(), decide()]);

    expect(results).toContainEqual(expect.objectContaining({ ok: true }));
    expect(results).toContainEqual(expect.objectContaining({ ok: false, status: 409 }));
    expect(claim).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'leave', status: 'Pending' } }));
    expect(balance).toHaveBeenCalledOnce();
    expect(balance).toHaveBeenCalledWith({
      where: { userId: 'applicant' }, data: { examLeaveUsed: { increment: 1.5 } },
    });
    expect(notify).toHaveBeenCalledOnce();
  });
});
