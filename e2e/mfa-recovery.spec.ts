import { expect, test } from '@playwright/test';
import { currentCode, TEST_PASSWORD } from './helpers/auth';

test('lost device requires a saved code and replacement authenticator', async ({ context, baseURL }) => {
  test.skip(process.env.E2E_DISPOSABLE_MFA !== '1' || baseURL !== 'http://localhost:5173',
    'Requires a fresh recovery-test@example.test admin in a disposable local database');
  let page: import('@playwright/test').Page;
  const signIn = async () => {
    // A pending dashboard redirect must not interrupt the next login.
    await page?.close();
    await context.clearCookies();
    page = await context.newPage();
    await page.goto('/login');
    await page.locator('input[type=email]').first().fill('recovery-test@example.test');
    await page.locator('input[type=password]').first().fill(TEST_PASSWORD);
    const reject = page.getByRole('button', { name: 'Reject all', exact: true });
    if (await reject.isVisible()) await reject.click();
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.locator('#login-totp').waitFor();
  };
  const pair = async () => {
    const key = await page.locator('#mfa-setup-key').innerText();
    await page.locator('#login-totp').fill(currentCode(key));
    await page.getByRole('button', { name: 'Verify and sign in' }).click();
    await page.waitForURL(url => url.pathname !== '/login');
    return key;
  };
  await signIn();
  const original = await pair();
  await page.goto('/settings?tab=security');
  await page.locator('#recovery-totp').fill(currentCode(original));
  await page.getByRole('button', { name: 'Generate replacement recovery code' }).click();
  const saved = await page.locator('code').filter({ hasText: /^[0-9a-f]{32}$/ }).innerText();
  const recover = async (code: string) => {
    await page.getByRole('button', { name: 'Use a recovery code' }).click();
    await page.locator('#login-totp').fill(code);
    const response = page.waitForResponse(r => r.url().endsWith('/auth/2fa/verify') && r.request().method() === 'POST');
    await page.getByRole('button', { name: 'Pair replacement device' }).click();
    return (await response).status();
  };
  await signIn();
  expect(await recover('0'.repeat(32))).toBe(401);
  await signIn();
  expect(await recover(saved)).toBe(200);
  expect(await pair()).not.toBe(original);
  await signIn();
  expect(await recover(saved)).toBe(401);
});
