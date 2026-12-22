(async () => {
  const send = type => chrome.runtime.sendMessage({ type });
  const credentials = await send('credentials');
  if (!credentials) return;
  if (credentials.failed) return alert('AuditIQ login link expired. Try opening the entry again.');
  const selectors = {
    'services.gst.gov.in': '#username',
    'www.tdscpc.gov.in': '#userId, input[name="userId"]',
    'www.mca.gov.in': 'input[id$="panel_1846244155-guidetextbox___widget"]',
    'unifiedportal-emp.epfindia.gov.in': '#username1',
  };
  const tax = location.hostname === 'eportal.incometax.gov.in';
  const visible = selector => [...document.querySelectorAll(selector)].find(el => el.getClientRects().length && !el.disabled);
  async function wait(find) {
    for (let i = 0; i < 200; i++) {
      const el = find();
      if (el) return el;
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    throw new Error('Field unavailable');
  }
  function fill(el, value) {
    el.focus();
    el.value = value;
    for (const event of ['input', 'change']) el.dispatchEvent(new Event(event, { bubbles: true }));
    el.blur();
    if (el.value !== value) throw new Error('Value rejected');
  }
  try {
    const user = await wait(() => visible(tax
      ? '#panAdhaarUserId, #panAadhaarUserId, input[name="panAdhaarUserId"], input[placeholder*="User ID" i], input[placeholder*="PAN" i]'
      : selectors[location.hostname]));
    fill(user, credentials.username);
    const password = () => visible('input[type=password]');
    if (tax && !password()) {
      const next = await wait(() => [...document.querySelectorAll('button')].find(el =>
        el.getClientRects().length && !el.disabled && /^continue$/i.test(el.textContent.trim())));
      next.click();
    }
    fill(await wait(password), credentials.password);
    if (['services.gst.gov.in', 'unifiedportal-emp.epfindia.gov.in'].includes(location.hostname)) {
      visible('input#captcha')?.focus();
    }
  } catch {
    alert('AuditIQ could not finish autofill. Check the user ID and complete login manually.');
  }
})();
