import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ShieldCheck, Lightning, X } from '@phosphor-icons/react';
import api from '@/services/api';
import { GoogleButton } from './GoogleButton';

type LinkState = { linked: boolean; email?: string; clientId: string; nonce: string; enabled: boolean };

export default function AccountSettings() {
  return <main className="mx-auto max-w-3xl space-y-6 p-5 sm:p-8">
    <h1 className="text-2xl font-semibold">Account settings</h1>
    <GoogleSettingsButton />
  </main>;
}

export function GoogleSettingsButton() {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<LinkState>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void api.get<LinkState>('/auth/google/link', { signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted) setStatus(data); })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [attempt]);
  const linked = status?.linked;
  return <section aria-label="Google sign-in" className="mb-6 flex flex-col gap-4 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-5 dark:border-indigo-800 dark:bg-indigo-950/40 sm:flex-row sm:items-center">
    <div className="flex min-w-0 flex-1 items-center gap-4">
      <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-white shadow-sm">
        <img src="/google-g.png" alt="" width={28} height={28} />
      </span>
      <div aria-live="polite" className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base font-semibold">Google sign-in</h2>
          {status && <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${linked ? 'bg-emerald-100 text-emerald-900' : 'bg-zinc-100 text-zinc-700'}`}>{linked ? 'Linked' : 'Not linked'}</span>}
        </div>
        <p className="mt-1 break-words text-sm text-foreground-muted">{failed ? 'Could not load your Google account.' : !status ? 'Checking connection…' : linked ? status.email : status.enabled ? 'Use a personal or work Google account to sign in.' : 'Google sign-in is unavailable.'}</p>
      </div>
    </div>
    <button type="button" disabled={!failed && !linked && !status?.enabled}
      className={linked ? 'btn-secondary' : 'rounded-xl bg-indigo-700 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-800 disabled:opacity-60'}
      onClick={() => { if (failed) { setFailed(false); setAttempt(n => n + 1); } else setOpen(true); }}>
      {failed ? 'Retry' : !status ? 'Checking…' : linked ? 'Manage link' : 'Link Google account'}
    </button>
    {open && <GoogleSettings close={() => { setOpen(false); setAttempt(n => n + 1); }} />}
  </section>;
}

export function GoogleSettings({ close }: { close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [config, setConfig] = useState<LinkState>();
  const [step, setStep] = useState<'intro' | 'confirm' | 'done'>('intro');
  const credential = useRef('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    const controller = new AbortController();
    void api.get<LinkState>('/auth/google/link', { signal: controller.signal })
      .then(({ data }) => setConfig(data))
      .catch(() => { if (!controller.signal.aborted) setError('Could not load account settings. Reopen to try again.'); });
    return () => { controller.abort(); node.close(); };
  }, []);
  async function confirm() {
    if (!config || !password || busy) return;
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/auth/google/link', { password, credential: credential.current, unlink: config.linked });
      setConfig(data);
      setStep('done');
      credential.current = '';
    } catch (err) {
      setError((err as { response?: {data?: {error?: string}} }).response?.data?.error || 'Could not update Google sign-in. Try again.');
    } finally {
      setBusy(false);
      setPassword('');
    }
  }
  const linked = config?.linked;
  return createPortal(
    <dialog ref={dialog} aria-labelledby="google-title" onCancel={close}
      className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-[486px] max-h-[92dvh] overflow-auto rounded-[28px] border border-zinc-200 bg-white p-5 text-[#161421] shadow-xl backdrop:bg-zinc-950/30 sm:p-6">
      <button type="button" onClick={close} aria-label="Close account settings" className="absolute top-3 right-3 grid size-10 place-items-center rounded-full bg-zinc-100 hover:bg-zinc-200"><X size={17} /></button>
      <div className="mt-8 mb-10 text-center text-[40px] font-bold tracking-[-0.055em] text-[#604ce3]">AuditIQ</div>
      <h2 id="google-title" className="mb-8 text-center text-[26px] font-semibold leading-[1.18] tracking-tight">
        {step === 'done' ? (linked ? 'Google account linked' : 'Google account unlinked') :
          step === 'confirm' ? 'Confirm your identity' : linked ? 'Your linked Google account' :
          <>Connect your <span className="text-[#604ce3]">Google</span><br />account to AuditIQ</>}
      </h2>
      {linked && <p className="mb-6 break-all text-center font-medium">{config.email}</p>}
      {!linked && step === 'intro' && <div className="space-y-5 rounded-xl border border-zinc-100 bg-[#f7f7fa] p-5 text-[15px]">
        <div className="flex gap-2"><ShieldCheck size={21} weight="fill" className="shrink-0" /><div><strong>Private sign-in</strong><p className="mt-1 text-zinc-600">Linking doesn’t give AuditIQ access to your Gmail messages or Drive files.</p></div></div>
        <div className="flex gap-2"><Lightning size={21} weight="fill" className="shrink-0" /><div><strong>Same AuditIQ account</strong><p className="mt-1 text-zinc-600">Choose a personal or work Google account. Your work email, files and permissions stay the same.</p></div></div>
      </div>}
      {step === 'intro' && config?.enabled && !linked && <GoogleButton config={config} onCredential={token => { credential.current = token; setStep('confirm'); }} />}
      <form onSubmit={e => { e.preventDefault(); if (step === 'confirm') void confirm(); else if (step === 'done') close(); else if (linked) setStep('confirm'); }}>
        {step === 'confirm' && <label className="block font-medium">AuditIQ password
          <input type="password" autoComplete="current-password" required className="mt-2 block w-full rounded-xl border border-zinc-300 bg-white p-3" value={password} onChange={e => setPassword(e.target.value)} /></label>}
        <p className="my-6 text-center text-sm leading-5 text-zinc-600">
          {step === 'done' ? (linked ? 'Next time, choose Sign in with Google.' : 'Use your AuditIQ password to sign in.') :
           linked ? 'Unlinking keeps your AuditIQ password active.' :
           config && !config.enabled ? 'Google sign-in is unavailable.' : 'Only link a Google account you control.'}
        </p>
        {error && <p role="alert" className="mb-4 text-sm text-red-700">{error}</p>}
        {(step !== 'intro' || linked) && <button type="submit" disabled={busy || (!config?.enabled && !linked && step !== 'done')}
          className="w-full rounded-lg bg-[#171329] px-3 py-4 font-medium text-white hover:bg-[#30294c] disabled:opacity-50">
          {busy ? 'Saving…' : step === 'done' ? 'Done' : linked ? 'Unlink Google account' : 'Confirm and link'}
        </button>}
      </form>
    </dialog>, document.body);
}
