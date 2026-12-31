import { useEffect, useRef, useState } from 'react';
import api from '../services/api';
import { formatApiError } from '../lib/apiErrors';
import { PanelCard } from './layout/PanelCard';
import { Button } from './ui/button';

type Status = { state: string; heartbeat?: string; lastAt?: string; nextAt?: string; result?: string };
const messages: Record<string, string> = {
  off: 'Off',
  opening: 'Waiting for the dedicated VPS browser. Check the operator email and worker if this persists.',
  ready: 'Sign in on the private desktop. Open the GST notices table, confirm the GSTIN and choose Check now.',
  queued: 'Check queued',
  running: 'Checking the session and notice table…',
  waiting: 'Active · Leave the notice list open on the private desktop.',
  identity: 'Paused · The GSTIN is missing, ambiguous or different. Verify the registration before retrying.',
  format: 'Paused · No readable notice rows. Check the table, filters and date range or import a workbook.',
  pagination: 'Paused · Could not safely finish pagination. Return to the first page and retry.',
  login: 'Paused · Sign in again or restart if the browser was closed.',
  failed: 'Paused · Check the private desktop and restart the session.',
};
const time = (value: string) => new Date(value).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST';

export default function GstWatchPanel({ clientId, refresh }: { clientId: string; refresh: (id: string) => Promise<void> }) {
  const [status, setStatus] = useState<Status>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const previous = useRef<string | undefined>(undefined);
  const url = '/gst-watch/' + encodeURIComponent(clientId);
  useEffect(() => {
    if (busy) return;
    const controller = new AbortController();
    async function poll() {
      try {
        const { data } = await api.get<Status>(url, { signal: controller.signal });
        if (controller.signal.aborted) return;
        setStatus(data);
        if (data.lastAt && previous.current !== data.lastAt) {
          previous.current = data.lastAt;
          await refresh(clientId);
        }
      } catch (e) {
        if (!controller.signal.aborted) setError(formatApiError(e));
      }
    }
    void poll();
    const timer = window.setInterval(poll, 15000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [url, busy, refresh, clientId]);

  async function action(command: string) {
    setError('');
    setBusy(true);
    try { await api.post(url + '/' + command, {}); }
    catch (e) { setError(formatApiError(e)); }
    finally { setBusy(false); }
  }
  const state = status?.state || 'off';
  const offline = status?.heartbeat && Date.now() - Date.parse(status.heartbeat) > 120000;
  return <PanelCard title="Scheduled GST checks" className="mb-4">
    <div className="space-y-3 text-sm">
      <p>One client per operator. Starting replaces your previous session. Sign in on the private VPS desktop and open the notices list in the same tab.</p>
      <p>Check now starts a 30-minute schedule for the displayed list. Changes and pauses are emailed to your staff account. Verify coverage against the portal.</p>
      <p role="status" className="font-medium">{offline ? 'Worker offline · Check the VPS service.' : status ? messages[state] : 'Loading…'}</p>
      {status?.lastAt && <p>Last successful check · {time(status.lastAt)} · {status.result}</p>}
      {status?.nextAt && state === 'waiting' && !offline && <p>Next check · {time(status.nextAt)}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={!status || busy} onClick={() => action('start')}>{state === 'off' ? 'Start session' : 'Restart session'}</Button>
        <Button type="button" variant="outline" disabled={busy || !!offline || ['off','opening','queued','running'].includes(state)} onClick={() => action('check')}>Check now</Button>
        {state !== 'off' && <Button type="button" variant="outline" disabled={busy} onClick={() => action('stop')}>Stop checks</Button>}
      </div>
      {error && <p role="alert" className="text-destructive">{error}</p>}
    </div>
  </PanelCard>;
}
