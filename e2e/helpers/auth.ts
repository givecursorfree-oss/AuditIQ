import { createHmac } from 'node:crypto';
import { base32Decode } from '../../server/src/lib/totp';

const testKeys = new Map<string, string>();

export function currentCode(secret: string) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const hash = createHmac('sha1', base32Decode(secret)).update(counter).digest();
  return String((hash.readUInt32BE(hash[19] & 15) & 0x7fffffff) % 1000000).padStart(6, '0');
}

import type { Page } from '@playwright/test';
import { dismissOverlays } from './audit';

export const TEST_PASSWORD = 'Admin@123';

/** MKD test accounts (seeded via npm run db:reset:force). */
export const USERS = {
  partner: { email: 'partner@mkd.co', role: 'Partner' },
  admin: { email: 'admin@mkd.co', role: 'Admin' },
  manager: { email: 'manager@mkd.co', role: 'Manager' },
  staff: { email: 'executive@mkd.co', role: 'Staff' },
  intern: { email: 'intern@mkd.co', role: 'Intern' },
  client: { email: 'client@mkd.co', role: 'Client' },
  hr: { email: 'hr@mkd.co', role: 'HR' },
  accounts: { email: 'accounts@mkd.co', role: 'Accounts' },
} as const;

const TOUR_SKIP_INIT = () => {
  localStorage.setItem(
    'auditiq:product-tour:v1',
    JSON.stringify({ version: 1, completed: true, completedSteps: [], completedAt: new Date().toISOString() })
  );
};

export async function login(page: Page, email: string) {
  await page.addInitScript(TOUR_SKIP_INIT);
  await page.goto('/login');
  await page.waitForLoadState('domcontentloaded');
  await page.locator('input[type="email"], input[name="email"]').first().fill(email);
  await page.locator('input[type="password"]').first().fill(TEST_PASSWORD);
  const rejectCookies = page.getByRole('button', { name: 'Reject all', exact: true });
  if (await rejectCookies.isVisible()) await rejectCookies.click();
  const signedIn = page.waitForResponse(r =>
    r.url().endsWith('/auth/login') && r.request().method() === 'POST', { timeout: 30_000 });
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  const response = await signedIn;
  if (!response.ok()) throw new Error(`Login failed (HTTP ${response.status()})`);
  if ((await response.json()).twoFactorRequired) {
    await page.locator('#login-totp').waitFor({ timeout: 15_000 });
    const key = page.locator('#mfa-setup-key');
    if (await key.isVisible()) testKeys.set(email, await key.innerText());
    const secret = testKeys.get(email) ?? (email === USERS.admin.email ? process.env.E2E_ADMIN_TOTP : process.env.E2E_PARTNER_TOTP);
    if (!secret) throw new Error('Use a fresh disposable database or supply the test account TOTP key.');
    await page.locator('#login-totp').fill(currentCode(secret));
    await page.getByRole('button', { name: 'Verify and sign in' }).click();
  }
  await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 30_000 });
  await page.waitForLoadState('domcontentloaded');
  await dismissOverlays(page);
}

export async function logout(page: Page) {
  await dismissOverlays(page);
  const signOut = page.getByRole('button', { name: /sign out/i });
  if (await signOut.isVisible().catch(() => false)) {
    await signOut.click();
    const confirm = page.getByRole('button', { name: /sign out/i }).last();
    if (await confirm.isVisible({ timeout: 2000 }).catch(() => false)) {
      await confirm.click();
    }
    await page.waitForURL(/\/login/, { timeout: 15_000 }).catch(() => undefined);
  }
}
