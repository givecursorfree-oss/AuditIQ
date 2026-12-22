const PORTALS = {
  GST: 'https://services.gst.gov.in/services/login',
  Income_Tax: 'https://eportal.incometax.gov.in/iec/foservices/#/login',
  EPF: 'https://unifiedportal-emp.epfindia.gov.in/epfo/',
};
// Credentials are only ever fetched from these AuditIQ API origins.
const API_ORIGINS = ['https://api.mkdandeker.com', 'https://auditiq.mkdandeker.com', 'http://localhost:3001', 'http://localhost:5173'];
const APP_TABS = ['https://auditiq.mkdandeker.com/*', 'http://localhost:5173/*'];
const JOB_TTL_MS = 5 * 60_000;
const keyFor = (tabId) => `tab:${tabId}`;

// Connect AuditIQ tabs that were already open when the extension was installed or updated.
chrome.runtime.onInstalled.addListener(async () => {
  for (const tab of await chrome.tabs.query({ url: APP_TABS })) {
    chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['app.js'] }).catch(() => undefined);
  }
});

chrome.tabs.onRemoved.addListener((tabId) => void chrome.storage.session.remove(keyFor(tabId)));

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!sender.tab || sender.frameId !== 0) return;

  if (msg.type === 'open') {
    let api;
    try { api = new URL(msg.apiBase); } catch { return; }
    if (typeof msg.token !== 'string' || !Object.hasOwn(PORTALS, msg.portal) || !API_ORIGINS.includes(api.origin)) return;
    (async () => {
      // Store the job before navigating so the portal page always finds it.
      const tab = await chrome.tabs.create({ url: 'about:blank', openerTabId: sender.tab.id });
      await chrome.storage.session.set({ [keyFor(tab.id)]: {
        portal: msg.portal, token: msg.token, apiBase: api.href.replace(/\/$/, ''), expires: Date.now() + JOB_TTL_MS,
      } });
      await chrome.tabs.update(tab.id, { url: PORTALS[msg.portal] });
    })();
    return;
  }

  const key = keyFor(sender.tab.id);
  (async () => {
    const job = (await chrome.storage.session.get(key))[key];
    if (!job || job.expires < Date.now() || new URL(sender.url).origin !== new URL(PORTALS[job.portal]).origin) return reply(null);
    if (msg.type === 'done') {
      await chrome.storage.session.remove(key);
      return reply(null);
    }
    const path = msg.type === 'credentials' ? 'redeem' : msg.type === 'captcha' && job.portal === 'GST' ? 'captcha' : null;
    if (!path) return reply(null);
    const res = await fetch(`${job.apiBase}/portal-handoff/${path}`, {
      method: 'POST', credentials: 'omit', cache: 'no-store', redirect: 'error',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: job.token, portal: job.portal, image: msg.image }),
    }).catch(() => null);
    reply(res?.ok ? await res.json() : { failed: true });
  })();
  return true;
});
