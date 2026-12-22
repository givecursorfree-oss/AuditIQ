document.documentElement.dataset.auditiqExtension = chrome.runtime.getManifest().version;

if (!window.auditiqBridge) {
  window.auditiqBridge = true;
  window.addEventListener('message', (e) => {
    if (e.source !== window || e.origin !== location.origin || e.data?.type !== 'AUDITIQ_PORTAL_LOGIN') return;
    const { token, portal, apiBase } = e.data;
    chrome.runtime.sendMessage({ type: 'open', token, portal, apiBase });
  });
}
