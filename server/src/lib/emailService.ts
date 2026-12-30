import { resolveMailSender, updatesRelayConfigured, type RequestAuthor } from './mailSender.js';
import prisma from './prisma.js';
import { getEnv } from './env.js';
import logger from './logger.js';
import {
  buildStableMessageId,
  messageIdDomainFromAddress,
  normalizeMessageId,
} from './dataRequestMail.js';
import { mailCtaButton, staffAppUrl } from './mailCta.js';
import { activeContacts, contactFields, contactsFor, indiaClock } from './calendarMailing.js';

// Immediate sends go through SMTP. Future sends are persisted in EmailOutbox
// and delivered by the scheduler with retry/backoff.
// All outgoing messages use the MKD Updates relay.

export interface EmailParams {
  requestAuthor?: RequestAuthor;
  to: string;
  cc?: string;
  subject: string;
  body: string; // HTML
  clientId?: string;
  engagementId?: string;
  templateKey?: string;
  metadata?: Record<string, unknown>;
  attachments?: EmailAttachment[];
  /** RFC Message-ID; generated when omitted. */
  messageId?: string;
  inReplyTo?: string;
  references?: string;
  /** Engagement team user ids for reply-trail mapping. */
  teamUserIds?: string[];
}

export interface EmailAttachment {
  filename: string;
  path?: string;
  content?: string;
  contentType?: string;
}

type SmtpTransport = {
  sendMail: (mail: Record<string, unknown>) => Promise<{ messageId?: string }>;
  verify: () => Promise<true>;
};

type NodemailerApi = {
  createTransport: (opts: Record<string, unknown>) => SmtpTransport;
  createTestAccount: () => Promise<{ user: string; pass: string }>;
  getTestMessageUrl: (info: unknown) => string | false | undefined;
};

export type SmtpTransportOptions = {
  host: string;
  port: number;
  secure: boolean;
  requireTLS: boolean;
  auth?: { user: string; pass: string } | {
    type: 'OAuth2'; user: string; clientId: string; clientSecret: string; refreshToken: string;
  };
  connectionTimeout: number;
  greetingTimeout: number;
  socketTimeout: number;
};

/** Port 465 is implicit TLS. 587 (and anything else) uses STARTTLS. */
export function buildSmtpTransportOptions(env: {
  SMTP_HOST: string;
  SMTP_PORT: number;
  SMTP_USER?: string;
  SMTP_PASSWORD?: string;
  SMTP_OAUTH_REFRESH_TOKEN?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
}): SmtpTransportOptions {
  const secure = env.SMTP_PORT === 465;
  const refreshToken = env.SMTP_OAUTH_REFRESH_TOKEN;
  const user = env.SMTP_USER;
  const clientId = env.GOOGLE_CLIENT_ID;
  const clientSecret = env.GOOGLE_CLIENT_SECRET;
  if (refreshToken && (!user || !clientId || !clientSecret || env.SMTP_HOST !== 'smtp.gmail.com')) {
    throw new Error('Gmail OAuth requires a sender, client ID and client secret');
  }
  if (!refreshToken && Boolean(env.SMTP_USER) !== Boolean(env.SMTP_PASSWORD)) {
    throw new Error('SMTP_USER and SMTP_PASSWORD must both be set');
  }
  return {
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure,
    requireTLS: !secure,
    auth: refreshToken && user && clientId && clientSecret
      ? { type: 'OAuth2', user, clientId, clientSecret, refreshToken }
      : env.SMTP_USER && env.SMTP_PASSWORD
        ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD }
        : undefined,
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 20_000,
  };
}

let transporter: SmtpTransport | null = null;
let nodemailerApi: NodemailerApi | null = null;
async function loadNodemailer(): Promise<NodemailerApi> {
  if (nodemailerApi) return nodemailerApi;
  const mod = (await import('nodemailer' as string)) as NodemailerApi & { default?: NodemailerApi };
  const api = typeof mod.createTransport === 'function' ? mod : mod.default;
  if (!api?.createTransport) {
    throw new Error('nodemailer is not installed');
  }
  nodemailerApi = api;
  return api;
}

async function getTransporter(): Promise<SmtpTransport> {
  const env = getEnv();
  const localCapture = env.NODE_ENV !== 'production' &&
    (env.SMTP_HOST === '127.0.0.1' || env.SMTP_HOST === 'localhost');
  if (!updatesRelayConfigured(env) && !localCapture) {
    throw new Error('SMTP is not configured for MKD Updates. Set SMTP_HOST=smtp-relay.gmail.com and SMTP_PORT=587.');
  }
  if (!transporter) {
    const nm = await loadNodemailer();
    // The existing mailbox credentials are reserved for incoming IMAP only.
    transporter = nm.createTransport({
      ...buildSmtpTransportOptions({ SMTP_HOST: env.SMTP_HOST!, SMTP_PORT: env.SMTP_PORT }),
      tls: { minVersion: 'TLSv1.2', rejectUnauthorized: true },
    });
  }
  return transporter;
}

export async function verifySmtp(): Promise<'ok'> {
  await (await getTransporter()).verify();
  logger.info('MKD Updates SMTP connection verified');
  return 'ok';
}

/**
 * Sends an email directly through SMTP. Every attempt is recorded as sent or
 * failed; this service deliberately does not create queued mail records.
 */
export async function sendEmail(params: EmailParams) {
  return deliverEmail(params, false);
}

async function deliverEmail(
  params: EmailParams,
  calendarDelivery: boolean
): Promise<{ id: string; status: string; previewUrl?: string; messageId?: string }> {
  if (calendarDelivery !== (params.templateKey === 'compliance-request')) {
    throw new Error('Compliance requests require a scheduled compliance delivery');
  }
  const env = getEnv();
  const sender = await resolveMailSender(env, params.requestAuthor, params.templateKey);
  const messageId =
    normalizeMessageId(params.messageId) ||
    buildStableMessageId(messageIdDomainFromAddress(sender || env.SMTP_USER));
  const metaBase: Record<string, unknown> = {
    ...(params.metadata || {}),
    messageId,
    sender,
    ...(params.teamUserIds?.length ? { teamUserIds: params.teamUserIds } : {}),
  };
  const paramsWithMeta: EmailParams = { ...params, messageId, metadata: metaBase };

  try {
    const tx = await getTransporter();
    const info = await tx.sendMail({
      from: sender,
      to: params.to,
      cc: params.cc,
      subject: params.subject,
      html: params.body,
      attachments: params.attachments,
      messageId,
      inReplyTo: params.inReplyTo,
      references: params.references,
    });
    const resolvedId = normalizeMessageId(info.messageId) || messageId;
    metaBase.messageId = resolvedId;
    const log = await createCommsLog(
      { ...paramsWithMeta, messageId: resolvedId, metadata: metaBase },
      'sent',
      undefined,
      new Date()
    );
    await recordOutboundThreadMessage({
      messageId: resolvedId,
      subject: params.subject,
      fromAddress: sender,
      toAddress: params.to,
      ccAddress: params.cc,
      bodyHtml: params.body,
      clientId: params.clientId,
      engagementId: params.engagementId,
      commsLogId: log.id,
      teamUserIds: params.teamUserIds,
    }).catch((err) =>
      logger.warn('Outbound thread record failed', { error: (err as Error).message, messageId: resolvedId })
    );
    return { id: log.id, status: 'sent', messageId: resolvedId };
  } catch (err) {
    const msg = (err as Error).message;
    logger.error('Email delivery failed', { error: msg, to: params.to });
    const log = await createCommsLog(paramsWithMeta, 'failed', msg);
    throw new EmailDeliveryError(msg, log.id);
  }
}

export async function recordOutboundThreadMessage(input: {
  messageId: string;
  subject: string;
  fromAddress: string;
  toAddress: string;
  ccAddress?: string;
  bodyHtml?: string;
  clientId?: string;
  engagementId?: string;
  commsLogId?: string;
  teamUserIds?: string[];
}) {
  const messageId = normalizeMessageId(input.messageId);
  if (!messageId) return null;
  return prisma.emailThreadMessage.upsert({
    where: { messageId },
    create: {
      messageId,
      direction: 'outbound',
      threadRootId: messageId,
      subject: input.subject,
      fromAddress: input.fromAddress,
      toAddress: input.toAddress,
      ccAddress: input.ccAddress,
      bodyHtml: input.bodyHtml,
      clientId: input.clientId,
      engagementId: input.engagementId,
      commsLogId: input.commsLogId,
      teamUserIds: input.teamUserIds?.length ? JSON.stringify(input.teamUserIds) : undefined,
    },
    update: {
      subject: input.subject,
      ccAddress: input.ccAddress,
      bodyHtml: input.bodyHtml,
      clientId: input.clientId,
      engagementId: input.engagementId,
      commsLogId: input.commsLogId,
      teamUserIds: input.teamUserIds?.length ? JSON.stringify(input.teamUserIds) : undefined,
    },
  });
}

export async function scheduleEmail(
  params: EmailParams,
  scheduledAt: Date,
  options: { allowImmediate?: boolean } = {}
): Promise<{ id: string; status: string; scheduledAt: Date }> {
  if (!(scheduledAt instanceof Date) || Number.isNaN(scheduledAt.getTime())) {
    throw new Error('A valid scheduled email date is required');
  }
  if (!options.allowImmediate && scheduledAt.getTime() <= Date.now()) {
    throw new Error('Scheduled email time must be in the future');
  }
  if (options.allowImmediate && scheduledAt.getTime() < Date.now() - 60_000) {
    throw new Error('Immediate scheduled email time is too old');
  }

  const outbox = await prisma.emailOutbox.create({
    data: {
      clientId: params.clientId,
      engagementId: params.engagementId,
      toAddress: params.to,
      ccAddress: params.cc,
      subject: params.subject,
      body: params.body,
      templateKey: params.templateKey || 'other',
      metadata: JSON.stringify({
        ...(params.metadata || {}),
        requestAuthor: params.requestAuthor,
        ...(params.teamUserIds?.length ? { teamUserIds: params.teamUserIds } : {}),
      }),
      attachments: params.attachments ? JSON.stringify(params.attachments) : undefined,
      scheduledAt,
    },
  });
  return { id: outbox.id, status: outbox.status, scheduledAt: outbox.scheduledAt };
}

async function createCommsLog(
  params: EmailParams,
  status: 'sent' | 'failed',
  errorMessage?: string,
  sentAt?: Date
) {
  return prisma.commsLog.create({
    data: {
      clientId: params.clientId,
      engagementId: params.engagementId,
      channel: 'email',
      templateKey: params.templateKey || 'other',
      toAddress: params.to,
      ccAddress: params.cc,
      subject: params.subject,
      body: params.body,
      status,
      errorMessage,
      sentAt,
      metadata: params.metadata ? JSON.stringify(params.metadata) : undefined,
    },
  });
}

function parseJsonObject(raw: string | null): Record<string, unknown> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function parseAttachments(raw: string | null): EmailAttachment[] | undefined {
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

const OUTBOX_RETRY_BASE_MS = 5 * 60 * 1000;
const OUTBOX_RETRY_CAP_MS = 6 * 60 * 60 * 1000;
const OUTBOX_STALE_PROCESSING_MS = 15 * 60 * 1000;

export async function processEmailOutbox(
  limit = 25,
  now = new Date(),
  calendarsOnly = false
): Promise<{ processed: number; sent: number; failed: number; retried: number }> {
  const staleCutoff = new Date(now.getTime() - OUTBOX_STALE_PROCESSING_MS);
  await prisma.emailOutbox.updateMany({
    where: {
      status: 'processing', lastAttemptAt: { lt: staleCutoff },
      ...(calendarsOnly ? { calendarIssueId: { not: null } } : {}),
    },
    data: { status: 'scheduled' },
  });

  const due = await prisma.emailOutbox.findMany({
    where: {
      ...(calendarsOnly ? { calendarIssueId: { not: null } } : {}),
      status: 'scheduled',
      scheduledAt: { lte: now },
      OR: [{ retryAt: null }, { retryAt: { lte: now } }],
    },
    orderBy: [{ scheduledAt: 'asc' }, { createdAt: 'asc' }],
    take: Math.max(1, Math.min(limit, 100)),
  });

  let sent = 0;
  let failed = 0;
  let retried = 0;
  for (const candidate of due) {
    const claimed = await prisma.emailOutbox.updateMany({
      where: { id: candidate.id, status: 'scheduled' },
      data: {
        status: 'processing',
        attempts: { increment: 1 },
        lastAttemptAt: now,
      },
    });
    if (claimed.count !== 1) continue;

    const outbox = await prisma.emailOutbox.findUnique({ where: { id: candidate.id } });
    if (!outbox) continue;

    const metadata = parseJsonObject(outbox.metadata);
    try {
      let attachments = parseAttachments(outbox.attachments);
      if (outbox.calendarIssueId) {
        const issue = await prisma.calendarIssue.findUniqueOrThrow({
          where: { id: outbox.calendarIssueId },
          select: { firmId: true, requestDate: true, mailing: { select: { enabled: true } } },
        });
        const client = outbox.clientId && await prisma.client.findFirst({
          where: { id: outbox.clientId, ...activeContacts(issue.firmId) },
          select: contactFields,
        });
        const clock = indiaClock(now);
        if (!issue.mailing.enabled || !client || !contactsFor(client).has(outbox.toAddress) ||
            outbox.templateKey !== 'compliance-request' || issue.requestDate !== clock.date || !clock.ready) {
          await prisma.emailOutbox.update({
            where: { id: outbox.id }, data: { status: 'cancelled', errorMessage: 'Request expired, disabled or contact changed' },
          });
          continue;
        }
        attachments = undefined;
      }
      const teamUserIds = Array.isArray(metadata.teamUserIds)
        ? metadata.teamUserIds.filter((x): x is string => typeof x === 'string')
        : undefined;
      const author = metadata.requestAuthor as Partial<RequestAuthor> | undefined;
      if (author !== undefined && (!author || typeof author.userId !== 'string' || typeof author.firmId !== 'string')) {
        throw new Error('Invalid scheduled request author');
      }
      await deliverEmail({
        ...(outbox.calendarIssueId && { messageId: '<calendar-' + outbox.id + '@mkdandeker.com>' }),
        requestAuthor: author as RequestAuthor | undefined,
        to: outbox.toAddress,
        cc: outbox.calendarIssueId ? undefined : outbox.ccAddress ?? undefined,
        subject: outbox.subject,
        body: outbox.body,
        clientId: outbox.clientId ?? undefined,
        engagementId: outbox.engagementId ?? undefined,
        templateKey: outbox.templateKey,
        metadata: { ...metadata, outboxId: outbox.id },
        attachments,
        teamUserIds,
      }, Boolean(outbox.calendarIssueId));
      await prisma.emailOutbox.update({
        where: { id: outbox.id },
        data: { status: 'sent', sentAt: now, retryAt: null, errorMessage: null },
      });
      if (typeof metadata.templateSendId === 'string') {
        await prisma.templateSend
          .update({
            where: { id: metadata.templateSendId },
            data: { deliveryStatus: 'sent', sentAt: now },
          })
          .catch((err) => logger.warn('Template send history update failed', {
            error: (err as Error).message,
            templateSendId: metadata.templateSendId,
          }));
      }
      sent++;
    } catch (err) {
      const message = (err as Error).message;
      const retryDelay = Math.min(
        OUTBOX_RETRY_CAP_MS,
        OUTBOX_RETRY_BASE_MS * 2 ** Math.max(0, outbox.attempts - 1)
      );
      const smtpUnavailable = /SMTP is not configured|Unable to initialize SMTP transport/.test(message);
      const terminal = !smtpUnavailable && outbox.attempts >= outbox.maxAttempts;
      await prisma.emailOutbox.update({
        where: { id: outbox.id },
        data: terminal
          ? { status: 'failed', failedAt: now, errorMessage: message, retryAt: null }
          : { status: 'scheduled', retryAt: new Date(now.getTime() + retryDelay), errorMessage: message },
      });
      if (terminal && typeof metadata.templateSendId === 'string') {
        await prisma.templateSend
          .update({
            where: { id: metadata.templateSendId },
            data: { deliveryStatus: 'failed' },
          })
          .catch((err) => logger.warn('Template send failure update failed', {
            error: (err as Error).message,
            templateSendId: metadata.templateSendId,
          }));
      }
      if (terminal) failed++;
      else retried++;
    }
  }

  return { processed: sent + failed + retried, sent, failed, retried };
}
export class EmailDeliveryError extends Error {
  constructor(message: string, public readonly logId: string) {
    super(message);
    this.name = 'EmailDeliveryError';
  }
}

// ── Templates ─────────────────────────────────────────────────────────

const wrap = (firmName: string, body: string) => `
<div style="font-family:Arial,sans-serif;max-width:640px;margin:0 auto;color:#1f2937;line-height:1.55">
  <div style="background:#1e3a8a;color:#fff;padding:16px 24px;border-radius:6px 6px 0 0">
    <h2 style="margin:0;font-size:18px;font-weight:600">${esc(firmName)}</h2>
  </div>
  <div style="padding:24px;border:1px solid #e5e7eb;border-top:0;border-radius:0 0 6px 6px">${body}</div>
  <p style="text-align:center;color:#6b7280;font-size:12px;margin-top:16px">
    This is an automated message from AuditIQ. Please contact your CA firm through the portal or your usual support channel.
  </p>
</div>`;

function esc(value: string): string {
  return value.replace(/[&<>"']/g, (ch) =>
    ch === '&' ? '&amp;' : ch === '<' ? '&lt;' : ch === '>' ? '&gt;' : ch === '"' ? '&quot;' : '&#39;'
  );
}

export const emailTemplates = {
  passwordReset(p: { firmName: string; recipientName: string; resetUrl: string }) {
    const body = `
      <p>Dear ${esc(p.recipientName)},</p>
      <p>We received a request to reset your AuditIQ password. This link expires in 1 hour.</p>
      <p style="margin:20px 0 8px">${mailCtaButton(p.resetUrl, 'Reset password', '#2563eb')}</p>
      <p>If you did not request this, you can ignore this email. Your password will stay the same.</p>
      <p>Warm regards,<br/>${esc(p.firmName)}</p>`;
    return { subject: 'Reset your AuditIQ password', body: wrap(p.firmName, body) };
  },

  emailVerification(p: { firmName: string; recipientName: string; verifyUrl: string }) {
    const body = `
      <p>Dear ${esc(p.recipientName)},</p>
      <p>Thank you for registering with ${esc(p.firmName)}. Verify your email to open the client portal. This link expires in 24 hours.</p>
      <p style="margin:20px 0 8px">${mailCtaButton(p.verifyUrl, 'Verify email address', '#2563eb')}</p>
      <p>Warm regards,<br/>${esc(p.firmName)}</p>`;
    return { subject: 'Verify your AuditIQ account', body: wrap(p.firmName, body) };
  },

  welcome(p: { firmName: string; clientName: string; portalUrl: string; loginEmail: string; tempPassword: string; documentChecklist: string[] }) {
    const items = p.documentChecklist.map(d => `<li>${d}</li>`).join('');
    const body = `
      <p>Dear ${p.clientName},</p>
      <p>Welcome to ${p.firmName}. Your secure client portal is ready. You can use it to upload documents,
      view filing progress, and download invoices.</p>
      <p><strong>Your portal login:</strong></p>
      <ul>
        <li>URL: <a href="${p.portalUrl}">${p.portalUrl}</a></li>
        <li>Email: ${p.loginEmail}</li>
        <li>Temporary password: <code>${p.tempPassword}</code></li>
      </ul>
      <p>Please change your password on first login.</p>
      <p><strong>To get started, please upload the following documents:</strong></p>
      <ul>${items}</ul>
      <p>Warm regards,<br/>${p.firmName}</p>`;
    return { subject: `Welcome to ${p.firmName} — Your portal access`, body: wrap(p.firmName, body) };
  },

  documentFollowup(p: { firmName: string; clientName: string; documents: string[]; engagementTitle: string; attempt: number; portalUrl?: string }) {
    const items = p.documents.map(d => `<li>${d}</li>`).join('');
    const heading = p.attempt === 1
      ? 'Friendly reminder — documents pending'
      : `Reminder #${p.attempt} — documents still pending`;
    const portal = p.portalUrl || `${getEnv().CLIENT_URL.replace(/\/$/, '')}/client/dashboard`;
    const body = `
      <p>Dear ${p.clientName},</p>
      <p>This is a polite ${p.attempt > 1 ? `${p.attempt === 2 ? 'second' : 'third'} ` : ''}reminder regarding the documents we requested for
      <strong>${p.engagementTitle}</strong>. We are still awaiting:</p>
      <ul>${items}</ul>
      <p>Please upload these via your client portal at your earliest convenience so that we can proceed with the work.</p>
      <p style="margin:20px 0 8px">${mailCtaButton(portal, 'Open client portal', '#2563eb')}</p>
      <p>If you have any questions or need help, just reply to this email and we'll be happy to assist.</p>
      <p>Warm regards,<br/>${p.firmName}</p>`;
    return { subject: `${heading} — ${p.engagementTitle}`, body: wrap(p.firmName, body) };
  },

  deadlineReminder(p: { firmName: string; clientName: string; deadlineTitle: string; dueDate: Date; daysAway: number; pendingDocs: string[] }) {
    const items = p.pendingDocs.length
      ? `<p><strong>Documents still pending from your side:</strong></p><ul>${p.pendingDocs.map(d => `<li>${d}</li>`).join('')}</ul>`
      : '<p>We have everything we need from your side — thank you.</p>';
    const body = `
      <p>Dear ${p.clientName},</p>
      <p>This is a reminder that <strong>${p.deadlineTitle}</strong> is due on
      <strong>${p.dueDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' })}</strong>
      (${p.daysAway} day${p.daysAway === 1 ? '' : 's'} away).</p>
      ${items}
      <p>Please reach out if you have any concerns.</p>
      <p>Warm regards,<br/>${p.firmName}</p>`;
    return { subject: `Deadline reminder: ${p.deadlineTitle} — due in ${p.daysAway} day(s)`, body: wrap(p.firmName, body) };
  },

  filingConfirmation(p: { firmName: string; clientName: string; engagementTitle: string; udin: string; filedOn: Date }) {
    const body = `
      <p>Dear ${p.clientName},</p>
      <p>We are pleased to confirm that <strong>${p.engagementTitle}</strong> has been successfully filed on
      ${p.filedOn.toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' })}.</p>
      <p><strong>UDIN:</strong> ${p.udin}</p>
      <p>The filed document is available in your secure client portal for your records. Please keep it safely for future reference.</p>
      <p>Thank you for the opportunity to serve you.</p>
      <p>Warm regards,<br/>${p.firmName}</p>`;
    return { subject: `Filing confirmation — ${p.engagementTitle}`, body: wrap(p.firmName, body) };
  },

  billingManagerReminder(p: {
    managerName: string;
    clientName: string;
    engagementTitle: string;
    daysSince: number;
    engagementId: string;
  }) {
    const pending = staffAppUrl('/billing/pending');
    const eng = staffAppUrl(`/engagements/${p.engagementId}`);
    const body = `
      <p>Dear ${p.managerName},</p>
      <p><strong>${p.clientName}</strong> — engagement <strong>${p.engagementTitle}</strong> was filed
      ${p.daysSince} day${p.daysSince === 1 ? '' : 's'} ago and is still not billed.</p>
      <p>Please follow up: raise the invoice and move the engagement to the Billing stage.</p>
      <p style="margin:20px 0 8px">${mailCtaButton(pending, 'Open pending billing', '#2563eb')}${mailCtaButton(eng, 'View engagement', '#0f766e')}</p>`;
    return {
      subject: `Action required: bill ${p.clientName} — ${p.engagementTitle}`,
      body: wrap('AuditIQ', body),
    };
  },

  billingReminder(p: {
    firmName: string;
    clientName: string;
    engagementTitle: string;
    filedOn: Date;
    daysSince: number;
  }) {
    const body = `
      <p>Dear ${p.clientName},</p>
      <p>This is a gentle reminder regarding billing for <strong>${p.engagementTitle}</strong>,
      which was filed on ${p.filedOn.toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' })}
      (${p.daysSince} day${p.daysSince === 1 ? '' : 's'} ago).</p>
      <p>Please let us know if you have any questions about the invoice or payment process.</p>
      <p>Warm regards,<br/>${p.firmName}</p>`;
    return {
      subject: `Billing reminder — ${p.engagementTitle}`,
      body: wrap(p.firmName, body),
    };
  },

  taskDeadlineReminder(p: {
    firmName: string;
    assigneeName: string;
    taskTitle: string;
    engagementTitle: string;
    dueDate: Date;
    daysAway: number;
  }) {
    const body = `
      <p>Dear ${p.assigneeName},</p>
      <p>Reminder: task <strong>${p.taskTitle}</strong> for ${p.engagementTitle} is due on
      ${p.dueDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' })}
      (${p.daysAway} day${p.daysAway === 1 ? '' : 's'} away).</p>
      <p>Warm regards,<br/>${p.firmName}</p>`;
    return {
      subject: `Task deadline: ${p.taskTitle}`,
      body: wrap(p.firmName, body),
    };
  },

  dailyDigest(p: {
    firmName: string;
    recipientName: string;
    date: Date;
    sections: Record<string, unknown>;
  }) {
    const dateLabel = p.date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    const s = p.sections;
    const lines: string[] = [`<p>Good morning, ${p.recipientName}. Here is your digest for ${dateLabel}.</p>`];

    const overdue = (s.overdueTasks as { title: string }[] | undefined) || [];
    if (overdue.length) {
      lines.push(`<p><strong>Overdue tasks (${overdue.length})</strong></p><ul>${overdue.map((t) => `<li>${t.title}</li>`).join('')}</ul>`);
    }
    const dueToday = (s.pendingTasks as { title: string }[] | undefined) || [];
    if (dueToday.length) {
      lines.push(`<p><strong>Due today (${dueToday.length})</strong></p><ul>${dueToday.map((t) => `<li>${t.title}</li>`).join('')}</ul>`);
    }
    const dueSoon = (s.tasksDueSoon as { title: string }[] | undefined) || [];
    if (dueSoon.length) {
      lines.push(`<p><strong>Due within 7 days (${dueSoon.length})</strong></p><ul>${dueSoon.map((t) => `<li>${t.title}</li>`).join('')}</ul>`);
    }
    const attendance = s.attendanceSummary as
      | { presentToday: number; absentToday: number; awayNow: number }
      | undefined;
    if (attendance) {
      lines.push(
        `<p><strong>Attendance today:</strong> ${attendance.presentToday} present, ${attendance.absentToday} absent, ${attendance.awayNow} away.</p>`
      );
    }
    if (s.pendingBillingCount) {
      lines.push(`<p><strong>Pending billing:</strong> ${s.pendingBillingCount} engagement(s) filed but not billed.</p>`);
    }
    if (s.pendingApprovalsCount) {
      lines.push(`<p><strong>Claims awaiting approval:</strong> ${s.pendingApprovalsCount}</p>`);
    }

    return {
      subject: `AuditIQ Daily Digest — ${dateLabel}`,
      body: wrap(p.firmName, lines.join('')),
    };
  },
};
