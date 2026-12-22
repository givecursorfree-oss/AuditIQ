(async () => {
  const ask = (msg) => chrome.runtime.sendMessage(msg);
  const $ = (s) => document.querySelector(s);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const visible = (el) => !!el && el.getClientRects().length > 0 && !el.disabled;
  const firstVisible = (selector) => [...document.querySelectorAll(selector)].find(visible);
  const waitFor = async (fn, ms = 30000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(200)) {
      const v = fn();
      if (v) return v;
    }
    return null;
  };
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  // Per-key events: GST only clears its invalid_captcha flag on keystrokes; Angular/React read the value from input events.
  const type = (el, text) => {
    el.focus();
    setValue.call(el, '');
    el.dispatchEvent(new Event('input', { bubbles: true }));
    for (const ch of text) {
      const key = { key: ch, keyCode: ch.charCodeAt(0), which: ch.charCodeAt(0), bubbles: true };
      el.dispatchEvent(new KeyboardEvent('keydown', key));
      el.dispatchEvent(new KeyboardEvent('keypress', key));
      setValue.call(el, el.value + ch);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new KeyboardEvent('keyup', key));
    }
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };

  const creds = await ask({ type: 'credentials' });
  if (!creds) return;
  if (creds.failed) return alert('AuditIQ login link expired. Click auto-login again.');

  const USER = {
    'services.gst.gov.in': '#username',
    'eportal.incometax.gov.in': '#panAdhaarUserId, #panAadhaarUserId, input[name="panAdhaarUserId"]',
    'unifiedportal-emp.epfindia.gov.in': '#username1, #username',
  }[location.hostname];
  const password = () => firstVisible('input[type="password"]');

  try {
    const user = await waitFor(() => firstVisible(USER));
    if (!user) throw new Error('user field');
    type(user, creds.username);
    if (location.hostname === 'eportal.incometax.gov.in' && !password()) {
      (await waitFor(() => [...document.querySelectorAll('button')].find((b) => visible(b) && /^continue$/i.test(b.textContent.trim()))))?.click();
      // Income Tax keeps the password box disabled until the "secure access message" box is ticked.
      const secure = await waitFor(() => password() || [...document.querySelectorAll('input[type="checkbox"]')]
        .find((c) => /secure access/i.test(c.closest('label, mat-checkbox, div')?.textContent ?? '')));
      if (secure instanceof HTMLInputElement && secure.type === 'checkbox' && !secure.checked) secure.click();
    }
    const pass = await waitFor(password);
    if (!pass) throw new Error('password field');
    type(pass, creds.password);
    if (location.hostname === 'services.gst.gov.in') await solveGstCaptcha();
  } catch {
    alert('AuditIQ could not finish autofill. Complete the login manually.');
  } finally {
    ask({ type: 'done' });
  }

  async function solveGstCaptcha() {
    const wrongCaptchaShown = () => [...document.querySelectorAll('span, p, div')]
      .some((e) => e.childElementCount === 0 && visible(e) && e.textContent.trim() === 'Enter valid Letters shown');
    let lastSrc = '';
    for (let submits = 0, refreshes = 0; submits < 3 && refreshes <= 20; ) {
      const img = await waitFor(() => {
        const i = $('#imgCaptcha');
        return visible(i) && i.complete && i.naturalWidth && i.src !== lastSrc && i;
      }, 15000);
      if (!img) return;
      lastSrc = img.src;
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      canvas.getContext('2d').drawImage(img, 0, 0);
      const solved = await ask({ type: 'captcha', image: canvas.toDataURL('image/png') });
      if (!solved || solved.failed) return;
      if (!/^\d{6}$/.test(solved.text)) {
        refreshes++;
        $('button[ng-click="refreshCaptcha()"]')?.click();
        continue;
      }
      submits++;
      // GST empties the password after a wrong CAPTCHA.
      type(password(), creds.password);
      type($('#captcha'), solved.text);
      $('button[type="submit"]').click();
      // GST either leaves the login page or clears the CAPTCHA box and shows an error.
      const outcome = await waitFor(
        () => (!location.pathname.startsWith('/services/login') ? 'left' : $('#captcha')?.value === '' ? 'error' : null),
        20000,
      );
      // Never retry a credentials error: repeated wrong passwords can lock the GST account.
      if (outcome !== 'error' || !wrongCaptchaShown()) return;
    }
  }
})();
