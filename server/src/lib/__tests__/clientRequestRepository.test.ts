import { describe, expect, it, vi } from 'vitest';
import type { CreateEngagementFromRequestInput } from '../../repositories/ports.js';

const { updateMany, create } = vi.hoisted(() => ({
  updateMany: vi.fn(),
  create: vi.fn(),
}));

vi.mock('../prisma.js', () => {
  const tx = { clientRequest: { updateMany }, engagement: { create } };
  return {
    default: {
      clientRequest: tx.clientRequest,
      $transaction: (callback: (client: typeof tx) => unknown) => callback(tx),
    },
  };
});

import { prismaClientRequestRepository as requests } from '../../repositories/prisma/clientRequestRepository.js';

describe('client request review', () => {
  it('creates engagements only after claiming the pending request in the same firm', async () => {
    updateMany.mockResolvedValueOnce({ count: 0 });
    const engagement = { firmId: 'firm', clientRequestId: 'request' } as CreateEngagementFromRequestInput;

    await expect(requests.approveWithEngagements('request', 'reviewer', [engagement], 'firm'))
      .rejects.toMatchObject({ status: 409 });
    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'request', firmId: 'firm', status: 'pending' },
    }));
    expect(create).not.toHaveBeenCalled();
  });

  it('reports a conflict when a competing review prevents rejection', async () => {
    updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(requests.reject('request', 'firm', 'reviewer', null))
      .rejects.toMatchObject({ status: 409 });
  });
});
