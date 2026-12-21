document.documentElement.dataset.auditiqExtension = '1';

window.addEventListener('message', (e) => {
  if (e.source !== window || e.origin !== location.origin || e.data?.type !== 'AUDITIQ_PORTAL_LOGIN') return;
  const { token, url, apiBase } = e.data;
  chrome.runtime.sendMessage({ type: 'open', token, url, apiBase });
});
