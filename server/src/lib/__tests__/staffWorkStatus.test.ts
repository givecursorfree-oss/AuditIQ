import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  upsert: vi.fn(),
  findFirst: vi.fn(),
  update: vi.fn(),
}));

vi.mock('../prisma.js', () => ({
  default: {
    attendance: { findFirst: mocks.findFirst, update: mocks.update, create: vi.fn() },
    staffWorkStatus: { upsert: mocks.upsert },
  },
}));

import { syncAttendanceActivity, upsertStaffWorkStatus } from '../staffWorkStatus.js';

describe('staffWorkStatus', () => {
  it('retries a concurrent first heartbeat once with the same update', async () => {
    mocks.upsert.mockRejectedValueOnce({ code: 'P2002' }).mockResolvedValueOnce({ userId: 'u' });
    await expect(upsertStaffWorkStatus('u', { activityStatus: 'active' })).resolves.toEqual({ userId: 'u' });
    expect(mocks.upsert).toHaveBeenCalledTimes(2);
    expect(mocks.upsert.mock.calls[0]).toEqual(mocks.upsert.mock.calls[1]);
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('syncAttendanceActivity returns null when no attendance record for today', async () => {
    mocks.findFirst.mockResolvedValue(null);
    const result = await syncAttendanceActivity('user-1', 60, 30);
    expect(result).toBeNull();
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('syncAttendanceActivity increments active and away seconds', async () => {
    mocks.findFirst.mockResolvedValue({ id: 'att-1' });
    mocks.update.mockResolvedValue({ id: 'att-1', totalActiveSeconds: 60 });
    await syncAttendanceActivity('user-1', 45, 15);
    expect(mocks.update).toHaveBeenCalledWith({
      where: { id: 'att-1' },
      data: {
        totalActiveSeconds: { increment: 45 },
        totalAwaySeconds: { increment: 15 },
      },
    });
  });
});
