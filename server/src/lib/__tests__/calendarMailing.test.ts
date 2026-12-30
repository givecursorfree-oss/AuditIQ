import { describe, expect, it, vi } from 'vitest';
import { calendarRecipients, indiaClock, parseCalendarRules, requestsForMonth, requestEmail, sampleRules } from '../calendarMailing.js';

const findMany = vi.hoisted(() => vi.fn());
vi.mock('../prisma.js', () => ({ default: { client: { findMany } } }));

describe('date-specific compliance requests', () => {
  it('opens at 9 AM IST and stops at local midnight', () => {
    expect(indiaClock(new Date('2027-01-07T03:29:59Z')).ready).toBe(false);
    expect(indiaClock(new Date('2027-01-07T03:30:00Z'))).toEqual({ date: '2027-01-07', ready: true });
    expect(indiaClock(new Date('2027-01-07T18:30:00Z'))).toEqual({ date: '2027-01-08', ready: false });
  });

  it('groups same-day January items and uses only the correct reporting period', () => {
    const jan = requestsForMonth('2027-01', sampleRules);
    expect(jan.map(r => Number(r.date.slice(-2)))).toEqual([7, 10, 11, 13, 15, 18, 20, 22, 24, 30, 31]);
    expect(jan.at(-1)?.items).toHaveLength(2);
    expect(jan[1].items).toHaveLength(2);
    expect(jan[3].items.join(' ')).toContain('Quarterly GSTR-1');
    expect(JSON.stringify(jan)).not.toMatch(/PMT-06|Invoice Furnishing|November/);
    const { body, subject } = requestEmail(jan[0], 'A & B', 'https://example.test');
    expect(subject).toContain('7 January 2027');
    expect(body).toContain('December 2026');
    expect(body).toContain('A &amp; B');
    expect(body.match(/color:#[a-f0-9]{6}/gi)).toEqual(['color:#000000', 'color:#000000']);
    expect(body).not.toMatch(/GSTR|calendar|attached/i);
  });

  it('skips missing days and switches quarterly rules in February', () => {
    const feb = requestsForMonth('2027-02', sampleRules);
    expect(feb.map(r => Number(r.date.slice(-2)))).toEqual([7, 10, 11, 13, 15, 20, 25]);
    expect(feb[3].items.join(' ')).toContain('Invoice Furnishing');
    expect(requestsForMonth('2028-02', '29 Special')).toHaveLength(1);
  });

  it('supports dated replacements and exclusions without affecting the next month', () => {
    const rules = '7 Monthly\n2028-02-07 -\n15 Recurring\n2028-02-15 Special <date> & {month}\n31 Last';
    const feb = requestsForMonth('2028-02', rules);
    expect(feb).toHaveLength(1);
    expect(requestEmail(feb[0], '', 'https://example.test').body).toContain('Special &lt;date&gt; &amp; February 2028');
    expect(requestsForMonth('2028-03', rules)[0].items).toEqual(['Monthly']);
  });

  it.each(['32 Test', '0 Test', '2027-02-29 Test', '7', '   '])('rejects invalid rule %s', value => {
    expect(() => parseCalendarRules(value)).toThrow();
  });

  it('includes active portal users and deduplicates contacts', async () => {
    findMany.mockResolvedValueOnce([
      { id: '1', contactName: 'Client', contactEmail: ' Example@firm.test ', portalUsers: [
        { email: 'extra@firm.test', fullName: 'Extra', isActive: true },
        { email: 'inactive@firm.test', fullName: 'Inactive', isActive: false },
      ] },
      { id: '2', contactEmail: 'example@firm.test', portalUsers: [] },
      { id: '3', contactEmail: 'invalid', portalUsers: [] },
    ]);
    expect([...(await calendarRecipients('firm')).keys()]).toEqual(['example@firm.test', 'extra@firm.test']);
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: {
      firmId: 'firm', isActive: true, status: 'Active', archivedAt: null, recurringAutomationDisabled: false,
    } }));
  });
});
