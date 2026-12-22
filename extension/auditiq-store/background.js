const portals = {
  "GST": "https://services.gst.gov.in/services/login",
  "Income_Tax": "https://eportal.incometax.gov.in/iec/foservices/#/login",
  "MCA": "https://www.mca.gov.in/content/mca/global/en/foportal/fologin.html",
  "EPF": "https://unifiedportal-emp.epfindia.gov.in/epfo/",
  "TRACES": "https://www.tdscpc.gov.in/app/login.xhtml"
};
const api = 'https://api.mkdandeker.com/api';
const keyFor = id => 'tab:' + id;

chrome.runtime.onMessageExternal.addListener((msg, sender, reply) => {
  if (!sender.tab || sender.frameId !== 0 || sender.origin !== 'https://auditiq.mkdandeker.com') return;
  if (msg?.type === 'ping') {
    reply({ connected: true });
    return;
  }
  if (msg?.type !== 'open' || typeof msg.token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(msg.token)
    || !Object.hasOwn(portals, msg.portal)) return;
  (async () => {
    const tab = await chrome.tabs.create({ url: 'about:blank', openerTabId: sender.tab.id });
    const job = { portal: msg.portal, token: msg.token, expires: Date.now() + 300000 };
    await chrome.storage.session.set({ [keyFor(tab.id)]: job });
    await chrome.tabs.update(tab.id, { url: portals[job.portal] });
    reply({ opened: true });
  })().catch(() => reply({ opened: false }));
  return true;
});

chrome.tabs.onRemoved.addListener(id => { void chrome.storage.session.remove(keyFor(id)); });

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!sender.tab || sender.frameId !== 0 || msg?.type !== 'credentials') return;
  const key = keyFor(sender.tab.id);
  (async () => {
    const job = (await chrome.storage.session.get(key))[key];
    if (!job) return reply(null);
    const actual = new URL(sender.url);
    const expected = new URL(portals[job.portal]);
    if (actual.origin !== expected.origin || actual.pathname !== expected.pathname ||
        actual.hash !== expected.hash) return reply(null);
    await chrome.storage.session.remove(key);
    if (Date.now() >= job.expires) return reply({ failed: true });
    const response = await fetch(api + '/portal-handoff/redeem', {
      method: 'POST', redirect: 'error', credentials: 'omit', cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: job.token, portal: job.portal }),
    });
    reply(response.ok ? await response.json() : { failed: true });
  })().catch(() => reply({ failed: true }));
  return true;
});
