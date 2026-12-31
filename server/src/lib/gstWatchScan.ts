import type { Page } from 'playwright';
import { fulminateRows } from './fulminateRows.js';

export class ScanStopped extends Error {}
const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const fields = {
  noticeOrderId: ['noticedemandorderid','noticeorderid','noticeno','noticenumber','referenceno','referencenumber','noticeid','noticeorderno','noticeordernumber'],
  portalType: ['type','noticetype','typeofnotice','typeofnoticeorder'],
  portalDescription: ['description','noticeorderdescription','noticedescription','subject'],
  portalPeriod: ['period','taxperiod','financialyear','fy'],
  portalIssueDate: ['issuedate','dateofissue','dateofissuance','dateofnotice','dateofnoticeorder'],
  portalDueDate: ['duedate','replyduedate','duedateforreply','duedateofreply'],
  portalSourceStatus: ['status','noticestatus'],
};

function indianDate(value: string) {
  const m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(value);
  if (!m) throw new ScanStopped('format');
  const date = new Date(Date.UTC(+m[3], +m[2]-1, +m[1]));
  if (date.getUTCDate() !== +m[1] || date.getUTCMonth() !== +m[2]-1) throw new ScanStopped('format');
  return date;
}

export function parseNoticeGrid(headers: string[], rows: string[][]) {
  const keys = Object.keys(fields) as (keyof typeof fields)[];
  const cols = headers.map(h => keys.find(k => fields[k].includes(normalize(h))));
  if (!cols.includes('noticeOrderId') || !cols.some(c => c && c !== 'noticeOrderId')) return null;
  return rows.map(cells => {
    if (cells.length !== cols.length) throw new ScanStopped('format');
    const get = (key: keyof typeof fields) => cells[cols.indexOf(key)]?.trim();
    const noticeOrderId = get('noticeOrderId');
    if (!noticeOrderId || noticeOrderId.length > 191 || !/[a-z0-9]/i.test(noticeOrderId)) throw new ScanStopped('format');
    const patch: Record<string, string | Date> = {};
    for (const key of keys) {
      const val = get(key);
      if (key === 'noticeOrderId' || !val || /^(?:-+|n\/?a|not applicable)$/i.test(val)) continue;
      if (!key.endsWith('Date') && val.length > (key === 'portalDescription' ? 12000 : 191)) throw new ScanStopped('format');
      patch[key] = key.endsWith('Date') ? indianDate(val) : val;
      if (key === 'portalDueDate') patch.portalDueKind = 'date';
    }
    if (!Object.keys(patch).length) throw new ScanStopped('format');
    return { noticeOrderId, patch };
  });
}

export function checkIdentity(url: string, text: string, expected: string) {
  const u = new URL(url);
  if (!['https://services.gst.gov.in','https://return.gst.gov.in'].includes(u.origin) ||
      !u.pathname.includes('/auth/')) throw new ScanStopped('login');
  if (!/\/auth\/notices(?:\/|$)/i.test(u.pathname)) throw new ScanStopped('format');
  const ids = new Set(text.toUpperCase().match(/\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[A-Z0-9]\b/g));
  if (ids.size !== 1 || !ids.has(expected)) throw new ScanStopped('identity');
}

export type WatchRow = { noticeOrderId: string; patch: Record<string, string | Date> };

// Read only tables the operator has opened. Never activate a notice, attachment or reply action.
export async function readDashboard(page: Page, gstin: string) {
  const verify = async () => {
    if (page.isClosed() || await page.locator('#username:visible, #captcha:visible, input[type=password]:visible').count())
      throw new ScanStopped('login');
    checkIdentity(page.url(), await page.locator('body').innerText({ timeout: 5000 }), gstin);
  };
  const found = new Map<string, WatchRow>();
  const visited = new Set<string>();
  await verify();
  const first = page.locator('ul.pagination li:not(.disabled) > a:visible').filter({ hasText: /^\s*«\s*$/ });
  if (await first.count() === 1) {
    await first.click({ timeout: 4000 });
    await page.waitForTimeout(1200);
  }
  for (let i = 0; i < 30; i++) {
    await verify();
    const tables = page.locator('table:visible');
    const matches: WatchRow[][] = [];
    for (const t of await tables.all()) {
      const headers = await t.locator('thead tr:last-child th').allInnerTexts();
      if (!headers.length) continue;
      if (headers.some(h => /notice.*id/i.test(h)) && await t.locator('tbody tr:visible').count() === 1 &&
          /^no records found[.!]?$/i.test((await t.locator('tbody').innerText()).trim())) {
        matches.push([]);
        continue;
      }
      if (headers.some(h => /notice.*id/i.test(h))) {
        const source = await fulminateRows(t, i + 1);
        if (!source.length || source.length !== await t.locator('tbody tr:visible').count() ||
            source.some(row => row.capture_warnings.length)) throw new ScanStopped('format');
        const parsed = parseNoticeGrid(['Notice ID','Type','Description','Date of issuance','Due date','Period','Status'],
          source.map(r => [r.notice_id, r.type, r.description, r.issued_date, r.due_date,
            r.extra_columns.Period || r.extra_columns['Tax Period'] || '', r.extra_columns.Status || '']));
        if (parsed) matches.push(parsed);
        continue;
      }
      const rows = await t.locator('tbody tr:visible').evaluateAll(elements =>
        elements.map(el => Array.from(el.querySelectorAll('td') as ArrayLike<{ textContent: string | null }>, cell => cell.textContent?.trim() || '')));
      const parsed = parseNoticeGrid(headers, rows);
      if (parsed) matches.push(parsed);
    }
    if (matches.length !== 1) throw new ScanStopped('format');
    if (!matches[0].length) {
      if (i !== 0 || !/^no records found[.!]?$/im.test(await page.locator('body').innerText())) throw new ScanStopped('format');
      await verify();
      return [];
    }
    const fingerprint = JSON.stringify(matches[0]);
    if (visited.has(fingerprint)) throw new ScanStopped('pagination');
    visited.add(fingerprint);
    for (const row of matches[0]) {
      const key = row.noticeOrderId.toUpperCase();
      const existing = found.get(key);
      if (existing && JSON.stringify(existing.patch) !== JSON.stringify(row.patch)) throw new ScanStopped('format');
      found.set(key, row);
    }
    await verify();
    const next = page.locator('.pagination li:not(.disabled) > :is(a,button):visible, .dataTables_paginate .next:visible:not(.disabled)')
      .filter({ hasText: /^\s*(Next|›|»|>)\s*$/i });
    if (!await next.count() || await next.first().isDisabled()) return [...found.values()];
    if (await next.count() !== 1) throw new ScanStopped('pagination');
    await next.click({ timeout: 4000 });
    await page.waitForTimeout(1200);
  }
  throw new ScanStopped('pagination');
}
