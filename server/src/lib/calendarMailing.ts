import { clientPortalUrl, mailCtaButton } from './mailCta.js';
import { z } from 'zod';
import prisma from './prisma.js';
import logger from './logger.js';

export { updatesSender as calendarSender } from './mailSender.js';

const legacyRules = [
  '7 TDS / TCS payment – {previous}',
  '10 GSTR 7 – TDS – {previous}',
  '10 GSTR 8 – TCS – {previous}',
  '10 Professional tax on salaries – {previous}',
  '11 GSTR 1 – {previous}',
  '13 GSTR 1 – IFF – {previous}',
  '13 GSTR 5 – NRTP – {previous}',
  '13 GSTR 6 – ISD – {previous}',
  '15 PF & ESI payment – {previous}',
  '20 GSTR 3B – {previous}',
  '25 Monthly GST payment through Form PMT-06 by QRMP taxpayers, after adjusting eligible ITC and available ledger balances.',
].join('\n');


export const sampleRules = [
  '7 TDS and TCS payments for {previous} | Deduction and collection summaries, with any payment challans',
  '10 GSTR-7 and GSTR-8 for {previous} | GST deduction or collection statements and reconciliation details',
  '10 Professional tax for {previous}, where applicable | Payroll summary and professional tax payment confirmation',
  '11 Monthly GSTR-1 for {previous} | Sales register, credit notes and debit notes',
  '13 [interim] Invoice Furnishing Facility for {previous} | B2B invoice register and adjustments',
  '13 [quarter] Quarterly GSTR-1 for the quarter ended {previous} | Quarterly sales register and details of invoices already furnished',
  '13 GSTR-5 and GSTR-6 for {previous}, where applicable | Relevant sales, purchase or input service distribution records',
  '15 PF and ESI contributions for {previous} | Payroll and contribution summaries, with any payment receipts',
  '18 [quarter] GST CMP-08 for composition taxpayers | Turnover summary and payment details for the quarter ended {previous}',
  '20 Monthly GSTR-3B for {previous} | Output tax summary, input tax credit reconciliation and payment details',
  '22 [quarter] Quarterly GSTR-3B for regions on the 22nd schedule | Tax summary, input tax credit reconciliation and payment details for the quarter ended {previous}',
  '24 [quarter] Quarterly GSTR-3B for regions on the 24th schedule | Tax summary, input tax credit reconciliation and payment details for the quarter ended {previous}',
  '25 [interim] QRMP payment for {previous} | Form GST PMT-06 challan or payment status',
  '2027-01-30 Form 141 for applicable December 2026 deductions | Transaction summary and challan details',
  '2027-01-31 Quarterly non-salary TDS statement (Form 140) | Deductee reconciliation and challan summary for October to December 2026',
  '2027-01-31 Quarterly TCS statement (Form 143) | Collection records and challan summary for October to December 2026',
].join('\n');

// Upgrade the previous untouched example without replacing firm-specific edits.
export function requestRules(saved?: string) {
  return !saved || saved === legacyRules ? sampleRules : saved;
}

const ist = 330 * 60_000;
export function indiaClock(now: Date) {
  const local = new Date(now.getTime() + ist);
  return { date: local.toISOString().slice(0, 10), ready: local.getUTCHours() >= 9 };
}

export function parseCalendarRules(text: string) {
  const lines = text.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  if (!lines.length || lines.length > 150) throw new Error('Enter between 1 and 150 calendar lines.');
  return lines.map((line, i) => {
    const match = /^(?:(\d{4}-(?:0[1-9]|1[0-2]))-(0[1-9]|[12]\d|3[01])|([1-9]|[12]\d|3[01]))\s+(.{1,500})$/.exec(line);
    const error = new Error('Check calendar line ' + (i + 1) + '. Use a day or YYYY-MM-DD followed by up to 500 characters.');
    if (!match) throw error;
    const [, month, date, day, title] = match;
    if (month && new Date(month + '-' + date + 'T00:00:00Z').getUTCDate() !== Number(date)) throw error;
    if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(title)) throw error;
    if (!month && title === '-') throw error;
    const [, frequency, item] = /^(?:\[(quarter|interim)\] )?(.*)$/.exec(title)!;
    if (!item.trim() || item.startsWith('|')) throw error;
    return { month, day: Number(date || day), title: item, frequency };
  });
}


export function requestsForMonth(month: string, rules: string) {
  const first = new Date(month + '-01T00:00:00Z');
  const previous = new Date(+first - 86400_000).toLocaleDateString('en-IN', {
    timeZone: 'UTC', month: 'long', year: 'numeric',
  });
  const quarter = first.getUTCMonth() % 3 === 0;
  const entries = parseCalendarRules(requestRules(rules)).filter(e =>
    !e.frequency || e.frequency === (quarter ? 'quarter' : 'interim'));
  const days = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const label = first.toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  return Array.from({ length: days }, (_, i) => {
    const day = i + 1;
    const override = entries.filter(e => e.month === month && e.day === day);
    const items = (override.length ? override : entries.filter(e => !e.month && e.day === day))
      .filter(e => e.title !== '-')
      .map(e => e.title.replaceAll('{previous}', previous).replaceAll('{month}', label));
    return { date: month + '-' + String(day).padStart(2, '0'), label: day + ' ' + label, items };
  }).filter(row => row.items.length);
}

const escape = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

export function requestEmail(row: ReturnType<typeof requestsForMonth>[number], name = '', portal = clientPortalUrl()) {
  const items = row.items.map(item => {
    const [topic, ...details] = item.split('|');
    return '<li style="margin-bottom:12px"><strong>' + escape(topic.trim()) + '</strong>' +
      (details.length ? '<br>' + escape(details.join('|').trim()) : '') + '</li>';
  }).join('');
  const subject = 'Records requested for ' + row.label + ' | M.K. Dandeker & Co LLP';
  const body = '<div style="max-width:620px;margin:auto;background:#ffffff;font:16px/1.6 Arial,sans-serif;color:#000000">' +
    '<p style="border-bottom:1px solid #b8b8b8;padding-bottom:16px;font-size:17px"><strong>M.K. Dandeker &amp; Co LLP</strong><br>Chartered Accountants</p>' +
    '<p>Dear ' + escape(name.trim() || 'Client') + ',</p>' +
    '<p>Please share the following records through the client portal today, ' + row.label +
    ', so our team can complete its compliance review. Please provide only the items that apply to your organisation.</p>' +
    '<ul style="padding-left:22px">' + items + '</ul>' +
    '<p>' + mailCtaButton(portal, 'Open client portal', '#e5e7eb', '#000000') + '</p>' +
    '<p>If you have already submitted these records, no further action is needed. If any records are pending, please let us know when we can expect them.</p>' +
    '<p>Thank you for your assistance.</p><p>Kind regards,<br><strong>Compliance Team</strong><br>M.K. Dandeker &amp; Co LLP</p></div>';
  return { subject, body };
}

export function activeContacts(firmId: string) {
  return { firmId, status: 'Active', isActive: true, archivedAt: null, recurringAutomationDisabled: false };
}


export const contactFields = {
  id: true, contactEmail: true, contactName: true,
  portalUsers: { select: { email: true, fullName: true, isActive: true } },
} as const;

type ClientContacts = {
  contactEmail: string | null; contactName: string | null;
  portalUsers: { email: string; fullName: string; isActive: boolean }[];
};

export function contactsFor(client: ClientContacts) {
  const contacts = new Map<string, string>();
  const add = (address: string | null, name: string | null) => {
    const email = address?.trim().toLowerCase();
    if (email && z.string().email().max(191).safeParse(email).success) contacts.set(email, name ?? '');
  };
  add(client.contactEmail, client.contactName);
  for (const user of client.portalUsers) {
    if (user.isActive) add(user.email, user.fullName);
    else contacts.delete(user.email.trim().toLowerCase());
  }
  return contacts;
}

export async function calendarRecipients(firmId: string) {
  const clients = await prisma.client.findMany({
    where: activeContacts(firmId), select: contactFields, orderBy: { id: 'asc' },
  });
  const unique = new Map<string, { clientId: string; name: string }>();
  for (const client of clients) {
    for (const [address, name] of contactsFor(client)) {
      if (!unique.has(address)) unique.set(address, { clientId: client.id, name });
    }
  }
  return unique;
}

export async function queueComplianceRequests(now = new Date()) {
  const { date: requestDate, ready } = indiaClock(now);
  if (!ready) return;
  const configs = await prisma.calendarMailing.findMany({ where: { enabled: true, issues: { none: { requestDate } } } });
  for (const { firmId, rules, updatedAt } of configs) {
    try {
      const row = requestsForMonth(requestDate.slice(0, 7), rules).find(r => r.date === requestDate);
      if (!row) continue;
      const recipients = await calendarRecipients(firmId);
      if (!recipients.size) continue;
      await prisma.$transaction(async tx => {
        if (!await tx.calendarMailing.count({ where: { firmId, updatedAt, enabled: true } })) return;
        const issue = await tx.calendarIssue.create({ data: { firmId, requestDate }, select: { id: true } });
        const data = Array.from(recipients, ([toAddress, { clientId, name }]) => ({
          calendarIssueId: issue.id, clientId, toAddress, ...requestEmail(row, name),
          templateKey: 'compliance-request', scheduledAt: now,
        }));
        for (let i = 0; i < data.length; i += 100) {
          await tx.emailOutbox.createMany({ data: data.slice(i, i + 100) });
        }
      }, { timeout: 60000 });
    } catch (error) {
      if (!await prisma.calendarIssue.count({ where: { firmId, requestDate } })) {
        logger.error('Compliance request queue failed', { firmId, requestDate, error: String(error) });
      }
    }
  }
}
