const GST_LOGIN = 'https://services.gst.gov.in/services/login';
// Credentials are only ever fetched from these AuditIQ API origins.
const API_ORIGINS = ['https://api.mkdandeker.com', 'https://auditiq.mkdandeker.com', 'http://localhost:3001', 'http://localhost:5173'];

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!sender.tab) return;

  if (msg.type === 'open') {
    let api;
    try { api = new URL(msg.apiBase); } catch { return; }
    if (typeof msg.token !== 'string' || msg.url !== GST_LOGIN || !API_ORIGINS.includes(api.origin)) return;
    chrome.tabs.create({ url: GST_LOGIN, openerTabId: sender.tab.id }, (tab) => {
      chrome.storage.session.set({ [`tab:${tab.id}`]: { token: msg.token, apiBase: api.href.replace(/\/$/, '') } });
    });
    return;
  }

  if (!sender.url?.startsWith(GST_LOGIN)) return;
  const key = `tab:${sender.tab.id}`;
  (async () => {
    const job = (await chrome.storage.session.get(key))[key];
    if (!job) return reply(null);
    if (msg.type === 'done') {
      await chrome.storage.session.remove(key);
      return reply(null);
    }
    const path = msg.type === 'credentials' ? 'redeem' : msg.type === 'captcha' ? 'captcha' : null;
    if (!path) return reply(null);
    const res = await fetch(`${job.apiBase}/portal-handoff/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: job.token, image: msg.image }),
    }).catch(() => null);
    reply(res?.ok ? await res.json() : null);
  })();
  return true;
});
