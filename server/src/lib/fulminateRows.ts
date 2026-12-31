/// <reference lib="dom" />
/* Browser-side extract_notice_rows from eripathar/Fulminate
   Application/notices/notice_portal_list.py @ 596459b42394db93e4bd5725fd7a7dfa91ae3346.
   Adapted for visible rows in one selected table. No actions are invoked.

MIT License

Copyright (c) 2026 Pragadisan

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
import type { Locator } from 'playwright';

type Row = { notice_id: string; type: string; description: string; issued_date: string; due_date: string;
  extra_columns: Record<string, string>; capture_warnings: string[] };

export async function fulminateRows(table: Locator, pageNumber: number) {
  const rows = await table.evaluate((table: Element, pageNumber: number) => Array.from(table.querySelectorAll('tbody tr')).filter(tr => tr.getClientRects().length)
          .map((tr) => {
            const cells = Array.from(tr.children);
            const text = cells.map((td) => (td.textContent || '').replace(/\s+/g, ' ').trim());
            if (text.length < 6 || !text[0] || text[0] === 'No Records Found') return null;
            const headers = Array.from(tr.closest('table')?.querySelectorAll('thead th') || [])
              .map((th) => (th.textContent || '').replace(/\s+/g, ' ').trim());
            const indexFor = (pattern: RegExp) => {
              const found = headers.findIndex((header) => pattern.test(header));
              return found >= 0 && found < text.length ? found : -1;
            };
            const idIndex = indexFor(/notice.*(?:order)?.*id/i);
            const typeIndex = indexFor(/^type$/i);
            const descriptionIndex = indexFor(/description/i);
            const issuedIndex = indexFor(/date of issuance|issue date/i);
            const dueIndex = indexFor(/due date/i);
            const actionIndex = indexFor(/^action$/i);
            const missingHeaders = [idIndex, typeIndex, descriptionIndex, issuedIndex, dueIndex, actionIndex]
              .some((index) => index < 0) ? ['missing_required_headers'] : [];
            const actionCell = cells[actionIndex];
            const actions = actionCell ? Array.from(actionCell.querySelectorAll('a,button'))
              .filter((node) => {
                const style = window.getComputedStyle(node);
                return style.display !== 'none' && style.visibility !== 'hidden';
              })
              .map((node) => {
                const label = (node.textContent || node.getAttribute('aria-label') || '')
                  .replace(/\s+/g, ' ').trim();
                const evidence = Array.from(node.attributes)
                  .map((attribute) => `${attribute.name}=${attribute.value || ''}`).join(' ');
                let classification = 'unknown';
                if (/getGSTR3A|dwnldSuppDoc|download-doc(?:-secure)?/i.test(evidence)) classification = 'download';
                else if (/clickView/i.test(evidence)) classification = 'case_view';
                return { label, classification };
              }) : [];
            // Portal rows carry isRead ('Y'/'N') rendered as tr.read / tr.notread;
            // unviewed notices are bold. Deliberately NOT captured (product decision
            // : app read-state is independent. If ever needed, read the
            // row class list or underlying JSON model, never cell text.
            return {
              notice_id: text[idIndex] || '', type: text[typeIndex] || '', description: text[descriptionIndex] || '',
              issued_date: text[issuedIndex] || '', due_date: text[dueIndex] || '', action: text[actionIndex] || '',
              extra_columns: Object.fromEntries(headers.map((header, index) => [header, text[index] || ''])
                .filter(([, value], index) => value && ![idIndex, typeIndex, descriptionIndex, issuedIndex, dueIndex, actionIndex].includes(index))),
              actions, capture_warnings: missingHeaders, _page_number: pageNumber,
            };
          }).filter(Boolean), pageNumber);
  return rows.filter(Boolean) as Row[];
}
