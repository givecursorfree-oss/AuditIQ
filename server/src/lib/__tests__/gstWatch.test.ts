import { describe, it, expect } from 'vitest';
import { checkIdentity, parseNoticeGrid } from '../gstWatchScan.js';
import { differs } from '../gstWatchSave.js';
const id = '27ABCDE1234F1Z5';
const url = 'https://services.gst.gov.in/services/auth/notices';
describe('GST scheduled discovery', () => {
  it('requires an authenticated notice path and a single expected registration', () => {
    expect(() => checkIdentity(url, id, id)).not.toThrow();
    for (const text of ['', '28ABCDE1234F1Z5', id + ' 28ABCDE1234F1Z5'])
      expect(() => checkIdentity(url, text, id)).toThrow('identity');
    for (const address of ['https://example.org/services/auth/notices','https://services.gst.gov.in/services/login'])
      expect(() => checkIdentity(address, id, id)).toThrow('login');
  });
  it('parses portal dates as India day first and keeps missing fields untouched', () => {
    const rows = parseNoticeGrid(['Type', 'Notice/Demand Order ID', 'Date of issuance', 'Due date'], [['Order','X1','02/01/2027','-']]);
    expect(rows).toEqual([{noticeOrderId:'X1', patch:{portalType:'Order',portalIssueDate:new Date('2027-01-02T00:00:00Z')}}]);
    expect(differs({portalIssueDate:new Date('2027-01-02'),portalType:'Order',notes:'staff'},rows![0].patch)).toBe(false);
    expect(differs({portalType:'Other'},rows![0].patch)).toBe(true);
  });
  it('rejects invalid dates, absent identifiers and unrelated tables', () => {
    expect(parseNoticeGrid(['Client','Description'],[])).toBeNull();
    for(const row of [['REF','31/02/2026'],['','10/03/2026'],['too short']])
      expect(()=>parseNoticeGrid(['Notice ID','Due date'],[row])).toThrow('format');
  });
});
