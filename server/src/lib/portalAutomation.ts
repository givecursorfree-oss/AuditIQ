import fs from 'fs';
import path from 'path';
import logger from './logger.js';
import { isPaddleOcrReachable, solveGstCaptcha } from './paddleOcr.js';
import type { PortalCredentials } from './portalSync.js';

export type PortalLoginResult = {
  status: 'logged_in' | 'captcha_required' | 'mfa_required' | 'failed' | 'not_configured' | 'playwright_missing';
  portal: string;
  message: string;
  dashboardUrl?: string;
  screenshotPath?: string;
};

const PORTAL_URLS: Record<PortalCredentials['portal'], { login: string; dashboardHint: RegExp }> = {
  GST: {
    login: 'https://services.gst.gov.in/services/login',
    dashboardHint: /^https:\/\/services\.gst\.gov\.in\/services\/(?:auth|returns|dashboard)(?:[/?#]|$)/i,
  },
  Income_Tax: {
    login: 'https://eportal.incometax.gov.in/iec/foservices/#/login',
    dashboardHint: /incometax\.gov\.in/i,
  },
  TRACES: {
    login: 'https://www.tdscpc.gov.in/app/login.xhtml',
    dashboardHint: /tdscpc\.gov\.in\/app\/(deductor|dashboard|home)/i,
  },
};

function automationEnabled(): boolean {
  return process.env.PORTAL_AUTOMATION_ENABLED !== 'false';
}

function headless(): boolean {
  return process.env.PORTAL_AUTOMATION_HEADLESS === 'true';
}

function timeoutMs(): number {
  return parseInt(process.env.PORTAL_AUTOMATION_TIMEOUT_MS || '90000', 10);
}

async function loadPlaywright() {
  try {
    return await import('playwright');
  } catch {
    return null;
  }
}

async function fillFirst(
  page: import('playwright').Page,
  selectors: string[],
  value: string
): Promise<boolean> {
  for (const sel of selectors) {
    const el = page.locator(sel).first();
    if ((await el.count()) > 0) {
      await el.fill(value);
      return true;
    }
  }
  return false;
}

async function clickFirst(page: import('playwright').Page, selectors: string[]): Promise<boolean> {
  for (const sel of selectors) {
    const el = page.locator(sel).first();
    if ((await el.count()) > 0) {
      await el.click();
      return true;
    }
  }
  return false;
}

const GST_CAPTCHA_URL = /^https:\/\/services\.gst\.gov\.in\/services\/captcha(?:[?#]|$)/;
const GST_AUTH_URL = /^https:\/\/services\.gst\.gov\.in\/services\/authenticate(?:[?#]|$)/;
const GST_WRONG_CAPTCHA = 'SWEB_9000';
const GST_BAD_CREDENTIALS = 'AUTH_9002';
const GST_MAX_SUBMITS = 3;
const GST_MAX_REFRESHES = 20;

/** Tracks the shown GST CAPTCHA and saves image + answer to storage/gst-captcha whenever GST accepts the answer. */
async function watchGstCaptcha(page: import('playwright').Page): Promise<() => Buffer | undefined> {
  let shown: Buffer | undefined;
  let submitted: { png: Buffer; text: string } | undefined;
  page.on('response', async (res) => {
    if (GST_CAPTCHA_URL.test(res.url())) {
      submitted = undefined;
      shown = await res.body().catch(() => undefined);
    } else if (GST_AUTH_URL.test(res.url()) && submitted) {
      const pair = submitted;
      submitted = undefined;
      const body = (await res.json().catch(() => null)) as { errorCode?: string | null } | null;
      if (!body || body.errorCode === GST_WRONG_CAPTCHA) return;
      const dir = path.join(process.cwd(), 'storage', 'gst-captcha');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, `${pair.text}-${Date.now()}.png`), pair.png);
    }
  });
  await page.exposeFunction('gstCaptchaSubmitted', (text: string) => {
    if (shown && /^\d{6}$/.test(text)) submitted = { png: shown, text };
  });
  await page.evaluate(
    "document.addEventListener('submit', () => window.gstCaptchaSubmitted(document.getElementById('captcha')?.value ?? ''), true)"
  );
  return () => shown;
}

/**
 * Refreshes until OCR reads 6 digits, submits, and retries only on a wrong CAPTCHA.
 * Returns GST's errorCode ('' = CAPTCHA accepted, no error) or null when unsolved.
 */
async function autoSolveGstCaptcha(
  page: import('playwright').Page, shown: () => Buffer | undefined, password: string
): Promise<string | null> {
  const nextImage = async (prev: Buffer | undefined) => {
    for (let i = 0; i < 60 && shown() === prev; i++) await page.waitForTimeout(250);
    return shown() === prev ? undefined : shown();
  };
  const refresh = async (prev: Buffer) => {
    await page.locator('button[ng-click="refreshCaptcha()"]').click();
    return nextImage(prev);
  };
  let png = shown() ?? (await nextImage(undefined));
  for (let submits = 0, refreshes = 0; png && submits < GST_MAX_SUBMITS && refreshes <= GST_MAX_REFRESHES; ) {
    const guess = await solveGstCaptcha(png);
    if (!guess) {
      refreshes++;
      png = await refresh(png);
      continue;
    }
    submits++;
    // GST clears the password after a wrong CAPTCHA, which silently blocks the next submit.
    await page.locator('input[type="password"]:visible').first().fill(password);
    // Real keystrokes clear GST's invalid_captcha flag (fill() does not); the box must hold exactly the 6 digits, no stray space.
    const captcha = page.locator('#captcha');
    await captcha.fill('');
    await captcha.pressSequentially(guess, { delay: 30 });
    if ((await captcha.inputValue()) !== guess) {
      await captcha.fill('');
      await captcha.pressSequentially(guess, { delay: 30 });
    }
    const [res] = await Promise.all([
      page.waitForResponse((r) => GST_AUTH_URL.test(r.url()), { timeout: 15000 }).catch(() => null),
      page.locator('button[type="submit"]').click(),
    ]);
    // No /authenticate call means GST's form validation blocked the submit; retry on a fresh CAPTCHA.
    if (!res) {
      png = await refresh(png);
      continue;
    }
    const body = (await res.json().catch(() => null)) as { errorCode?: string | null } | null;
    if (!body) return 'unexpected response';
    if (body.errorCode !== GST_WRONG_CAPTCHA) return body.errorCode ?? '';
    png = await nextImage(png);
  }
  return null;
}

async function gstLogin(
  page: import('playwright').Page, credentials: PortalCredentials
): Promise<PortalLoginResult | undefined> {
  if (PORTAL_URLS.GST.dashboardHint.test(page.url())) return;
  if (new URL(page.url()).origin !== new URL(PORTAL_URLS.GST.login).origin) {
    return { portal: 'GST', status: 'failed', message: 'Unexpected GST login origin.' };
  }
  const username = page.locator('#username, input[name="username"], input[placeholder*="Username"]').first();
  await username.waitFor({ state: 'visible', timeout: 15000 });
  const ocr = await isPaddleOcrReachable();
  if (!ocr && headless()) {
    return { portal: 'GST', status: 'captcha_required', message: 'GST CAPTCHA OCR is unavailable. Open GST in a visible browser.' };
  }
  const shownCaptcha = await watchGstCaptcha(page);
  await username.fill(credentials.username);
  await page.locator('input[type="password"]:visible').first().fill(credentials.password);
  // The username reveals the CAPTCHA. Never retry credential errors: repeated wrong passwords can lock the account.
  const code = ocr ? await autoSolveGstCaptcha(page, shownCaptcha, credentials.password) : null;
  if (code) {
    return { portal: 'GST', status: 'failed',
      message: code === GST_BAD_CREDENTIALS ? 'GST rejected the username or password.' : `GST login failed (${code}).` };
  }
  if (code === null && headless()) {
    return { portal: 'GST', status: 'captcha_required', message: 'GST CAPTCHA was not solved automatically. Open GST in a visible browser.' };
  }
  // CAPTCHA accepted, or a visible browser where the operator solves it; either way an OTP may follow.
  try {
    await page.waitForURL(PORTAL_URLS.GST.dashboardHint, {
      timeout: headless() ? 20000 : timeoutMs(), waitUntil: 'domcontentloaded',
    });
  } catch (err) {
    if (!(err instanceof Error) || err.name !== 'TimeoutError') throw err;
    const otp = /\botp\b|one.time password/i.test(await page.locator('body').innerText());
    return { portal: 'GST', status: otp ? 'mfa_required' : 'captcha_required',
      message: headless() ? 'GST needs an OTP or manual step. Open GST in a visible browser.'
        : 'GST login timed out. Complete verification and submit in the visible browser.' };
  }
}

function detectCaptcha(pageText: string): boolean {
  return /captcha|security code|enter the characters/i.test(pageText);
}

function screenshotDir(): string {
  const dir = path.join(process.cwd(), 'storage', 'portal-sessions');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

/**
 * Playwright-based login to Indian government portals using vault credentials.
 * Captcha/MFA may require PORTAL_AUTOMATION_HEADLESS=false for manual completion.
 */
export async function loginGovernmentPortal(
  credentials: PortalCredentials
): Promise<PortalLoginResult> {
  if (!automationEnabled()) {
    return {
      status: 'not_configured',
      portal: credentials.portal,
      message: 'Portal automation disabled. Set PORTAL_AUTOMATION_ENABLED=true.',
    };
  }

  const pw = await loadPlaywright();
  if (!pw) {
    return {
      status: 'playwright_missing',
      portal: credentials.portal,
      message: 'Playwright not installed. Run: cd server && npm install && npx playwright install chromium',
    };
  }

  const cfg = PORTAL_URLS[credentials.portal];
  const browser = await pw.chromium.launch({
    headless: headless(),
    executablePath: process.env.PORTAL_CHROMIUM_PATH || undefined,
    args: credentials.portal === 'GST' ? [] : ['--disable-blink-features=AutomationControlled'],
  });

  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    locale: 'en-IN',
  });
  const page = await context.newPage();

  try {
    await page.goto(cfg.login, { waitUntil: 'domcontentloaded', timeout: timeoutMs() });
    await page.waitForTimeout(1500);

    if (credentials.portal === 'GST') {
      const pending = await gstLogin(page, credentials);
      if (pending) return pending;
      return { portal: 'GST', status: 'logged_in', message: 'GST login confirmed.' };
    } else if (credentials.portal === 'Income_Tax') {
      await fillFirst(page, ['input#panAdhaarUserId', 'input[name="panAdhaarUserId"]', 'input[placeholder*="PAN"]'], credentials.username);
      await fillFirst(page, ['input#password', 'input[name="password"]', 'input[type="password"]'], credentials.password);
      await clickFirst(page, ['button:has-text("Continue")', 'button:has-text("Login")', 'button[type="submit"]']);
    } else {
      await fillFirst(page, ['#userId', 'input[name="userId"]', 'input[id*="user"]'], credentials.username);
      await fillFirst(page, ['#psw', 'input[name="psw"]', 'input[type="password"]'], credentials.password);
      await clickFirst(page, ['input[type="submit"]', 'button[type="submit"]', 'a:has-text("Login")']);
    }

    await page.waitForTimeout(4000);

    const bodyText = await page.locator('body').innerText().catch(() => '');
    const url = page.url();

    if (detectCaptcha(bodyText)) {
      const shot = path.join(screenshotDir(), `${credentials.portal}-${credentials.clientId}-captcha.png`);
      await page.screenshot({ path: shot, fullPage: true }).catch(() => undefined);
      return {
        status: 'captcha_required',
        portal: credentials.portal,
        message: 'Captcha detected. Re-run with PORTAL_AUTOMATION_HEADLESS=false to solve in the browser window.',
        dashboardUrl: url,
        screenshotPath: shot,
      };
    }

    if (/otp|one.time|aadhaar.*otp|mobile.*otp/i.test(bodyText)) {
      return {
        status: 'mfa_required',
        portal: credentials.portal,
        message: 'OTP/MFA step required. Complete manually with headless=false.',
        dashboardUrl: url,
      };
    }

    if (cfg.dashboardHint.test(url) || /logout|sign out|dashboard|welcome/i.test(bodyText)) {
      const shot = path.join(screenshotDir(), `${credentials.portal}-${credentials.clientId}-dashboard.png`);
      await page.screenshot({ path: shot, fullPage: true }).catch(() => undefined);
      return {
        status: 'logged_in',
        portal: credentials.portal,
        message: 'Login appears successful.',
        dashboardUrl: url,
        screenshotPath: shot,
      };
    }

    const shot = path.join(screenshotDir(), `${credentials.portal}-${credentials.clientId}-failed.png`);
    await page.screenshot({ path: shot, fullPage: true }).catch(() => undefined);
    return {
      status: 'failed',
      portal: credentials.portal,
      message: 'Could not confirm dashboard after login. Check credentials or portal layout changes.',
      dashboardUrl: url,
      screenshotPath: shot,
    };
  } catch (err) {
    logger.error('Portal Playwright login error', { portal: credentials.portal, error: (err as Error).message });
    return {
      status: 'failed',
      portal: credentials.portal,
      message: (err as Error).message,
    };
  } finally {
    if (headless()) {
      await browser.close().catch(() => undefined);
    } else {
      // Keep browser open briefly for manual captcha/OTP — auto-close after timeout
      setTimeout(() => {
        void browser.close().catch(() => undefined);
      }, timeoutMs());
    }
  }
}

function sessionCookiePath(clientId: string, portal: string): string {
  return path.join(screenshotDir(), `${portal}-${clientId}-cookies.json`);
}

async function loadStoredCookies(
  context: import('playwright').BrowserContext,
  clientId: string,
  portal: string
): Promise<boolean> {
  const file = sessionCookiePath(clientId, portal);
  if (!fs.existsSync(file)) return false;
  try {
    const cookies = JSON.parse(fs.readFileSync(file, 'utf8')) as import('playwright').Cookie[];
    await context.addCookies(cookies);
    return true;
  } catch {
    return false;
  }
}

async function saveCookies(
  context: import('playwright').BrowserContext,
  clientId: string,
  portal: string
): Promise<void> {
  const cookies = await context.cookies();
  fs.writeFileSync(sessionCookiePath(clientId, portal), JSON.stringify(cookies, null, 2));
}

export type PortalSessionResult<T> = {
  status: PortalLoginResult['status'];
  portal: string;
  message?: string;
  data?: T;
};

/** Login (or reuse cookies), run scrape callback, persist session cookies. */
export async function runWithPortalSession<T>(
  credentials: PortalCredentials,
  scrape: (page: import('playwright').Page) => Promise<T>
): Promise<PortalSessionResult<T>> {
  if (!automationEnabled()) {
    return {
      status: 'not_configured',
      portal: credentials.portal,
      message: 'Portal automation disabled.',
    };
  }

  const pw = await loadPlaywright();
  if (!pw) {
    return {
      status: 'playwright_missing',
      portal: credentials.portal,
      message: 'Playwright not installed.',
    };
  }

  const cfg = PORTAL_URLS[credentials.portal];
  const browser = await pw.chromium.launch({
    headless: headless(),
    executablePath: process.env.PORTAL_CHROMIUM_PATH || undefined,
    args: credentials.portal === 'GST' ? [] : ['--disable-blink-features=AutomationControlled'],
  });
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'en-IN' });
  if (credentials.portal !== 'GST') await loadStoredCookies(context, credentials.clientId, credentials.portal);
  const page = await context.newPage();

  try {
    await page.goto(cfg.login, { waitUntil: 'domcontentloaded', timeout: timeoutMs() });
    await page.waitForTimeout(1500);

    let url = page.url();
    let bodyText = await page.locator('body').innerText().catch(() => '');

    if (!cfg.dashboardHint.test(url) && (credentials.portal === 'GST' || !/logout|sign out|dashboard/i.test(bodyText))) {
      if (credentials.portal === 'GST') {
        const pending = await gstLogin(page, credentials);
        if (pending) return pending;
      } else if (credentials.portal === 'Income_Tax') {
        await fillFirst(page, ['input#panAdhaarUserId', 'input[name="panAdhaarUserId"]'], credentials.username);
        await fillFirst(page, ['input#password', 'input[type="password"]'], credentials.password);
        await clickFirst(page, ['button:has-text("Continue")', 'button[type="submit"]']);
      } else {
        await fillFirst(page, ['#userId', 'input[name="userId"]'], credentials.username);
        await fillFirst(page, ['#psw', 'input[type="password"]'], credentials.password);
        await clickFirst(page, ['input[type="submit"]', 'button[type="submit"]']);
      }
      await page.waitForTimeout(4000);
      url = page.url();
      bodyText = await page.locator('body').innerText().catch(() => '');
    }

    if (detectCaptcha(bodyText)) {
      return { status: 'captcha_required', portal: credentials.portal, message: 'Captcha required.' };
    }
    if (/otp|one.time|aadhaar.*otp/i.test(bodyText)) {
      return { status: 'mfa_required', portal: credentials.portal, message: 'OTP required.' };
    }
    if (!cfg.dashboardHint.test(url) && (credentials.portal === 'GST' || !/logout|sign out|dashboard|welcome/i.test(bodyText))) {
      return { status: 'failed', portal: credentials.portal, message: 'Login not confirmed.' };
    }

    if (credentials.portal !== 'GST') await saveCookies(context, credentials.clientId, credentials.portal);
    const data = await scrape(page);
    return { status: 'logged_in', portal: credentials.portal, message: 'Scrape complete.', data };
  } catch (err) {
    logger.error('Portal session scrape error', { portal: credentials.portal, error: (err as Error).message });
    return { status: 'failed', portal: credentials.portal, message: (err as Error).message };
  } finally {
    await browser.close().catch(() => undefined);
  }
}
