import type { Prisma } from '@prisma/client';
import prisma from './prisma.js';

/** Ensure an engagement-linked group chat exists; returns room id or null. */
export async function ensureEngagementChatRoom(engagementId: string): Promise<string | null> {
  const existing = await prisma.chatRoom.findFirst({
    where: { engagementId },
    select: { id: true },
  });
  if (existing) return existing.id;

  const engagement = await prisma.engagement.findUnique({
    where: { id: engagementId },
    select: {
      id: true,
      title: true,
      clientId: true,
      members: { select: { userId: true } },
      partnerInChargeId: true,
      managerId: true,
      articleAssistantId: true,
    },
  });
  if (!engagement) return null;

  const participantIds = new Set(engagement.members.map(m => m.userId));
  if (engagement.partnerInChargeId) participantIds.add(engagement.partnerInChargeId);
  if (engagement.managerId) participantIds.add(engagement.managerId);
  if (engagement.articleAssistantId) participantIds.add(engagement.articleAssistantId);

  const portalUsers = await prisma.clientPortalUser.findMany({
    where: { clientId: engagement.clientId, isActive: true },
    select: { userId: true },
  });
  for (const pu of portalUsers) {
    if (pu.userId) participantIds.add(pu.userId);
  }

  const fallbackSender =
    engagement.partnerInChargeId || engagement.managerId || engagement.articleAssistantId;
  if (!fallbackSender && participantIds.size === 0) return null;
  if (fallbackSender) participantIds.add(fallbackSender);

  const room = await prisma.chatRoom.create({
    data: {
      name: engagement.title,
      type: 'group',
      engagementId: engagement.id,
      participants: {
        create: Array.from(participantIds).map((userId) => ({ userId })),
      },
    },
    select: { id: true },
  });
  return room.id;
}

/** Keep the room aligned with the assigned team and active portal users. */
export async function syncEngagementChatParticipants(
  engagementId: string,
  db: Prisma.TransactionClient = prisma
): Promise<void> {
  const room = await db.chatRoom.findFirst({
    where: { engagementId },
    select: { id: true },
  });
  // No room yet — it will be created with the correct team on first message.
  if (!room) return;

  const engagement = await db.engagement.findUnique({
    where: { id: engagementId },
    select: {
      clientId: true,
      partnerInChargeId: true,
      managerId: true,
      articleAssistantId: true,
      members: {
        where: { teamRole: { not: null } },
        select: { userId: true },
      },
    },
  });
  if (!engagement) return;

  const firmDesired = new Set<string>();
  if (engagement.partnerInChargeId) firmDesired.add(engagement.partnerInChargeId);
  if (engagement.managerId) firmDesired.add(engagement.managerId);
  if (engagement.articleAssistantId) firmDesired.add(engagement.articleAssistantId);
  for (const m of engagement.members) firmDesired.add(m.userId);

  const portalUsers = await db.clientPortalUser.findMany({
    where: { clientId: engagement.clientId, isActive: true },
    select: { userId: true },
  });
  const clientUserIds = new Set(
    portalUsers.map((p) => p.userId).filter((id): id is string => Boolean(id))
  );

  const existing = await db.chatParticipant.findMany({
    where: { roomId: room.id },
    select: { userId: true },
  });
  const existingIds = new Set(existing.map((p) => p.userId));

  const desired = new Set<string>([...firmDesired, ...clientUserIds]);

  const toAdd = [...desired].filter((id) => !existingIds.has(id));
  const toRemove = [...existingIds].filter((id) => !desired.has(id));

  if (toRemove.length > 0) {
    try {
      await db.chatParticipant.deleteMany({
        where: { roomId: room.id, userId: { in: toRemove } },
      });
    } catch (error) {
      // A failed transaction must roll back. Standalone reconciliation can retry by key.
      if (db !== prisma) throw error;
      for (const userId of toRemove) {
        await db.chatParticipant.delete({
          where: { roomId_userId: { roomId: room.id, userId } },
        });
      }
    }
  }
  if (toAdd.length > 0) {
    await db.chatParticipant.createMany({
      data: toAdd.map((userId) => ({ roomId: room.id, userId })),
      skipDuplicates: true,
    });
  }
}

export async function postEngagementChatMessage(
  engagementId: string,
  senderId: string,
  content: string,
  messageType: 'text' | 'system' = 'text'
): Promise<void> {
  const roomId = await ensureEngagementChatRoom(engagementId);
  if (!roomId) return;
  await prisma.chatMessage.create({
    data: { roomId, senderId, content, messageType },
  });
}
