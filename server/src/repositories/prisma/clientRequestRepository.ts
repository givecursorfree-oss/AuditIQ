import prisma from '../../lib/prisma.js';
import { UseCaseError } from '../../use-cases/errors.js';
import type {
  ClientRequestRepository,
  CreateEngagementFromRequestInput,
  PendingClientRequestRow,
} from '../ports.js';

export const prismaClientRequestRepository: ClientRequestRepository = {
  async findPendingById(requestId, firmId) {
    return prisma.clientRequest.findFirst({
      where: { id: requestId, firmId, status: 'pending' },
      include: { client: true },
    }) as Promise<PendingClientRequestRow | null>;
  },

  async approveWithEngagements(requestId, reviewerId, engagements, firmId) {
    return prisma.$transaction(async (tx) => {
      const { count } = await tx.clientRequest.updateMany({
        where: { id: requestId, firmId, status: 'pending' },
        data: {
          status: 'approved',
          reviewedById: reviewerId,
          reviewedAt: new Date(),
        },
      });
      if (count === 0) {
        throw new UseCaseError('This request has already been reviewed', 409);
      }

      const created = [];
      for (const data of engagements) {
        const eng = await tx.engagement.create({
          data: {
            ...data,
            status: 'Planning',
            currentStage: 'Engagement request',
            requestStatus: 'awaiting_letter_signature',
            letterStatus: 'draft',
          },
        });
        created.push(eng);
      }
      return created;
    });
  },

  async reject(requestId, firmId, reviewerId, reason) {
    const { count } = await prisma.clientRequest.updateMany({
      where: { id: requestId, firmId, status: 'pending' },
      data: {
        status: 'rejected',
        reviewedById: reviewerId,
        reviewedAt: new Date(),
        rejectionReason: reason,
      },
    });
    if (count === 0) {
      throw new UseCaseError('This request has already been reviewed', 409);
    }
  },
};
