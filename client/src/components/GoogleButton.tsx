import { useEffect, useRef, useState } from 'react';
import api from '@/services/api';

type GoogleIdentity = {
  initialize(config: { client_id: string; nonce: string; callback: (r: { credential: string }) => void }): void;
  renderButton(target: HTMLElement, options: Record<string, string>): void;
};

export function GoogleButton({ onCredential, config }: { config?: {clientId:string; nonce:string; enabled:boolean}; onCredential: (token: string) => void }) {
  const [failed, setFailed] = useState(false);
  const target = useRef<HTMLDivElement>(null);
  const latest = useRef(onCredential);
  useEffect(() => { latest.current = onCredential; }, [onCredential]);
  useEffect(() => {
    let active = true;
    const button = target.current;
    const identity = () => (window as Window & { google?: { accounts?: { id?: GoogleIdentity } } }).google?.accounts?.id;
    void (config ? Promise.resolve({data: config}) : api.get('/auth/google/config')).then(({ data }) => {
      if (!active || !data.enabled || !button) return;
      function render() {
        const sdk = identity();
        if (!active || !button || !sdk) return;
        sdk.initialize({ client_id: data.clientId, nonce: data.nonce,
          callback: ({ credential }) => { if (active) latest.current(credential); } });
        button.replaceChildren();
        sdk.renderButton(button, { theme: 'outline', size: 'large', text: 'signin_with' });
      }
      if (identity()) return render();
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.onload = render;
      script.onerror = () => { if (active) setFailed(true); };
      document.head.appendChild(script);
    }).catch(() => { /* Password sign-in remains available. */ });
    return () => { active = false; };
  }, [config]);
  if (failed) return <p role="alert">Google sign-in could not load. Check your connection and try again.</p>;
  return <div className="mt-4 flex justify-center" ref={target} />;
}
