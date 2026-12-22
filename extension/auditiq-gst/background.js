const portals = {
  "GST": "https://services.gst.gov.in/services/login",
  "Income_Tax": "https://eportal.incometax.gov.in/iec/foservices/#/login",
  "MCA": "https://www.mca.gov.in/content/mca/global/en/foportal/fologin.html",
  "EPF": "https://unifiedportal-emp.epfindia.gov.in/epfo/",
  "TRACES": "https://www.tdscpc.gov.in/app/login.xhtml"
};
// Credentials are only ever fetched from these AuditIQ API origins.
const API_ORIGINS = ['https://api.mkdandeker.com', 'https://auditiq.mkdandeker.com', 'http://localhost:3001', 'http://localhost:5173'];

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!sender.tab) return;

  if (msg.type === 'open') {
    let api;
    try { api = new URL(msg.apiBase); } catch { return; }
    if (typeof msg.token !== 'string' || !Object.values(portals).includes(msg.url) || api.pathname !== '/api' || sender.frameId !== 0 || !API_ORIGINS.includes(api.origin)) return;
    chrome.tabs.create({ url: 'about:blank', openerTabId: sender.tab.id }, async (tab) => {
      await chrome.storage.session.set({ [`tab:${tab.id}`]: { url: msg.url, token: msg.token, apiBase: api.href.replace(/\/$/, '') } });
      await chrome.tabs.update(tab.id, { url: msg.url });
    });
    return;
  }

  if (sender.frameId !== 0 || !Object.values(portals).includes(sender.url)) return;
  const key = `tab:${sender.tab.id}`;
  (async () => {
    const job = (await chrome.storage.session.get(key))[key];
    if (!job || sender.url !== job.url) return reply(null);
    if (msg.type === 'done') {
      await chrome.storage.session.remove(key);
      return reply(null);
    }
    const path = msg.type === 'credentials' ? 'redeem' : msg.type === 'captcha' ? 'captcha' : null;
    if (!path) return reply(null);
    const res = await fetch(`${job.apiBase}/portal-handoff/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: job.token, portal: Object.keys(portals).find(key => portals[key] === job.url), image: msg.image }),
    }).catch(() => null);
    await chrome.storage.session.remove(key);
    reply(res?.ok ? await res.json() : { failed: true });
  })();
  return true;
});
