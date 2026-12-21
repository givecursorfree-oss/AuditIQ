(async () => {
  const ask = (msg) => chrome.runtime.sendMessage(msg);
  const $ = (s) => document.querySelector(s);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const visible = (el) => !!el && el.offsetParent !== null;
  const waitFor = async (fn, ms = 15000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(200)) {
      const v = fn();
      if (v) return v;
    }
    return null;
  };
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  // Per-key events: GST only clears its invalid_captcha flag on keystrokes, and Angular reads the value from input events.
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
  const wrongCaptchaShown = () => [...document.querySelectorAll('span, p, div')]
    .some((e) => e.childElementCount === 0 && visible(e) && e.textContent.trim() === 'Enter valid Letters shown');

  const creds = await ask({ type: 'credentials' });
  if (!creds) return;
  const user = await waitFor(() => visible($('#username')) && $('#username'));
  const pass = () => [...document.querySelectorAll('input[type="password"]')].find(visible);
  if (!user) return;
  type(user, creds.username);
  await waitFor(pass);
  type(pass(), creds.password);

  let lastSrc = '';
  for (let submits = 0, refreshes = 0; submits < 3 && refreshes <= 20; ) {
    const img = await waitFor(() => {
      const i = $('#imgCaptcha');
      return visible(i) && i.complete && i.naturalWidth && i.src !== lastSrc && i;
    });
    if (!img) break;
    lastSrc = img.src;
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    canvas.getContext('2d').drawImage(img, 0, 0);
    const solved = await ask({ type: 'captcha', image: canvas.toDataURL('image/png') });
    if (!solved) break;
    if (!/^\d{6}$/.test(solved.text)) {
      refreshes++;
      $('button[ng-click="refreshCaptcha()"]')?.click();
      continue;
    }
    submits++;
    // GST empties the password after a wrong CAPTCHA.
    type(pass(), creds.password);
    type($('#captcha'), solved.text);
    $('button[type="submit"]').click();
    // GST either leaves the login page or clears the CAPTCHA box and shows an error.
    const outcome = await waitFor(
      () => (!location.pathname.startsWith('/services/login') ? 'left' : $('#captcha')?.value === '' ? 'error' : null),
      20000,
    );
    // Never retry a credentials error: repeated wrong passwords can lock the GST account.
    if (outcome !== 'error' || !wrongCaptchaShown()) break;
  }
  ask({ type: 'done' });
})();
