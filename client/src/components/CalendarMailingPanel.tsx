import { useEffect, useReducer, useState } from 'react';
import { isAxiosError } from 'axios';
import api from '@/services/api';

const path = '/dashboard/calendar-mailing';
type Settings = {
  enabled: boolean;
  rules: string;
  sender: string;
  today: string;
  recipientCount: number;
  smtpConfigured: boolean;
  lastDate?: string;
  counts: { status: string; _count: number }[];
};

export default function CalendarMailingPanel() {
  const [config, setConfig] = useState<Settings>();
  const [rules, setRules] = useState('');
  const [month, setMonth] = useState('');
  const [enabled, setEnabled] = useState(false);
  type View = {
    messages: { date: string; label: string; subject: string; body: string }[];
    selected: number;
    error: string;
    notice: string;
    busy: boolean;
  };
  const [{ messages, selected, error, notice, busy }, update] = useReducer(
    (state: View, change: Partial<View>) => ({ ...state, ...change }),
    { messages: [], selected: 0, error: '', notice: '', busy: false }
  );

  async function load() {
    const { data } = await api.get<Settings>(path);
    setConfig(data);
    setRules(data.rules);
    setMonth(previous => previous || data.today.slice(0, 7));
    setEnabled(data.enabled);
  }
  useEffect(() => { void load().catch(() => update({ error: 'Unable to load mailing settings.' })); }, []);

  async function run(action: 'save' | 'preview') {
    update({ busy: true, notice: '', error: '' });
    try {
      if (action === 'save') {
        await api.put(path, { rules, enabled });
        await load();
        update({ notice: enabled ? 'Date-based requests enabled.' : 'Saved. Automatic delivery is off.' });
      } else {
        const { data } = await api.post<typeof messages>(path + '/preview', { rules, month });
        update({ messages: data, selected: 0, notice: data.length ? '' : 'No requests are scheduled for this month.' });
      }
    } catch (e) {
      const data = isAxiosError(e) ? e.response?.data : null;
      update({ error: data?.error || 'Unable to complete this action. Check the email preview and try again.' });
    } finally { update({ busy: false }); }
  }

  if (!config) return error ? <p role="alert">{error}</p> : null;
  const message = messages[selected];
  return <details className="mb-5 rounded-xl border bg-card p-4 text-sm">
    <summary className="cursor-pointer font-semibold">
      Client compliance requests · {config.enabled ? 'On' : 'Off'} · {config.recipientCount} unique recipients
    </summary>
    <div className="mt-4 space-y-3">
      <p><strong>{config.sender}</strong></p>
      <p>At 9 AM IST on each listed date, each active client contact and portal user receives one private email requesting that day's records. No calendar is attached.</p>
      <p className="text-muted-foreground">Requests go to all eligible addresses. No automatic tax or state matching is applied. Prospects, archived clients and clients with recurring automation disabled are excluded.</p>
      {config.lastDate && <p>Latest requests · {config.lastDate} · {config.counts.map(c => c._count + ' ' + c.status).join(' · ')}</p>}
      <label className="block font-medium" htmlFor="mailing-rules">Request schedule</label>
      <p id="mailing-help">Enter one item per line, for example <code>7 TDS payment | Payment challan</code>. Use a date such as 2027-01-07 to replace that day's monthly requests, or 2027-01-07 - to skip it.</p>
      <p>Use [quarter] for January, April, July and October, or [interim] for the other months. {'{previous}'} and {'{month}'} insert the previous and current months.</p>
      <textarea id="mailing-rules" aria-describedby="mailing-help" className="w-full rounded-lg border bg-background p-3 font-mono text-sm" rows={10}
        maxLength={12000} value={rules} disabled={busy} onChange={e => { setRules(e.target.value); update({ messages: [], notice: '' }); }} />
      <div className="flex flex-wrap items-center gap-3">
        <input disabled={busy} type="month" aria-label="Preview month" className="rounded border bg-background p-2" value={month}
          onChange={e => { setMonth(e.target.value); update({ messages: [], notice: '' }); }} />
        <button type="button" className="btn-secondary" disabled={busy || !month} onClick={() => run('preview')}>Preview requests</button>
      </div>
      {message && <div className="space-y-3">
        <p>{messages.length} request dates · Select a date to review its email</p>
        <div className="flex flex-wrap gap-2">{messages.map((item, i) =>
          <button key={item.date} type="button" aria-pressed={selected === i}
            className={selected === i ? 'btn-primary' : 'btn-secondary'} onClick={() => update({ selected: i })}>{item.label}</button>
        )}</div>
        <strong className="block">{message.subject}</strong>
        <iframe title="Request email preview" sandbox="" className="h-[32rem] w-full rounded-lg border bg-white" srcDoc={message.body} />
      </div>}
      <p>Review dates and exceptions before enabling. Saving after 9 AM can trigger today's request. Turning delivery off cancels pending requests.</p>
      {!config.smtpConfigured && <p role="alert">Configure the MKD Updates relay on smtp-relay.gmail.com, port 587, before enabling requests.</p>}
      <div className="flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={enabled} disabled={busy || (!config.smtpConfigured && !enabled)}
            onChange={e => { setEnabled(e.target.checked); update({ notice: '' }); }} />Enable scheduled requests
        </label>
        <button type="button" className="btn-primary" disabled={busy} onClick={() => run('save')}>Save request settings</button>
      </div>
      {error && <p role="alert" className="text-destructive">{error}</p>}
      {notice && <p role="status">{notice}</p>}
    </div>
  </details>;
}
