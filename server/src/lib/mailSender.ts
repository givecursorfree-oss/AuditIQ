import { z } from 'zod';
import prisma from './prisma.js';
import { isDataRequestCategory } from './dataRequestMail.js';

export const updatesAddress = 'updates@mkdandeker.com';
export const updatesSender = 'MKD Updates <' + updatesAddress + '>';

export function updatesRelayConfigured(env: { SMTP_HOST?: string; SMTP_PORT?: number }) {
  return env.SMTP_HOST === 'smtp-relay.gmail.com' && env.SMTP_PORT === 587;
}

export class RequestSenderError extends Error {}

export type RequestAuthor = { userId: string; firmId: string };

export async function resolveMailSender(
  env: { SMTP_HOST?: string; SMTP_PORT?: number; SMTP_FROM: string },
  author?: RequestAuthor,
  templateKey?: string
) {
  if (isDataRequestCategory(templateKey)) {
    if (!author?.userId || !author.firmId) throw new RequestSenderError('Data requests require a staff sender.');
    if (!updatesRelayConfigured(env)) {
      throw new RequestSenderError('Ask your administrator to configure the MKD Workspace SMTP relay before sending data requests.');
    }
  }
  if (!author) return updatesSender;
  // Validate the staff author for audit attribution, never for the From header.
  const address = z.string().email().regex(/@mkdandeker\.com$/i);
  const staff = await prisma.user.findFirst({
    where: { id: author.userId, firmId: author.firmId, isActive: true, role: { not: 'Client' } },
    select: { email: true },
  });
  const email = staff?.email.trim().toLowerCase();
  if (!email || !address.safeParse(email).success) throw new RequestSenderError('An active MKD staff mailbox is required for this request.');
  return updatesSender;
}
