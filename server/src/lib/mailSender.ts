import { z } from 'zod';
import prisma from './prisma.js';

export type RequestAuthor = { userId: string; firmId: string };

export async function resolveMailSender(
  env: { SMTP_HOST?: string; SMTP_FROM: string },
  author?: RequestAuthor
) {
  if (env.SMTP_HOST !== 'smtp-relay.gmail.com') return env.SMTP_FROM;
  const mailbox = env.SMTP_FROM.trim().match(/^(?:AuditIQ <([^<>]+)>|([^<>]+))$/i);
  const shared = mailbox?.[1] ?? mailbox?.[2];
  const address = z.string().email().regex(/@mkdandeker\.com$/i);
  if (!address.safeParse(shared).success) throw new Error('Workspace relay requires a firm sender');
  if (!author) return env.SMTP_FROM;
  const staff = await prisma.user.findFirst({
    where: { id: author.userId, firmId: author.firmId, isActive: true, role: { not: 'Client' } },
    select: { email: true },
  });
  const email = staff?.email.trim().toLowerCase();
  if (!email || !address.safeParse(email).success) throw new Error('An active firm mailbox is required for this request');
  return email;
}
