import { chromium, type Page } from 'playwright';
import type { PortalCredentials } from './portalSync.js';

const urls = {
  GST: 'https://services.gst.gov.in/services/login',
  Income_Tax: 'https://eportal.incometax.gov.in/iec/foservices/#/login',
};

export async function fillVaultTab(page: Page, entry: PortalCredentials) {
  if (entry.portal === 'TRACES') throw new Error('Unsupported portal');
  const url = urls[entry.portal];
  const checkOrigin = () => {
    if (new URL(page.url()).origin !== new URL(url).origin) throw new Error('Unexpected portal');
  };
  page.setDefaultTimeout(15000);
  await page.goto(url, { waitUntil: 'commit', timeout: 25000 });
  const user = page.locator(entry.portal === 'GST' ? '#username'
    : '#panAdhaarUserId, #panAadhaarUserId, input[name="panAdhaarUserId"], input[placeholder*="User ID" i], input[placeholder*="PAN" i]').first();
  await user.waitFor({ timeout: 30000 });
  checkOrigin();
  await user.fill(entry.username);
  const pass = page.locator('input[type=password]:visible').first();
  if (entry.portal === 'Income_Tax' && !await pass.isVisible()) {
    await user.blur();
    await page.getByRole('button', { name: /^Continue$/i }).first().click({ timeout: 5000 });
  }
  await pass.waitFor();
  checkOrigin();
  await pass.fill(entry.password);
  await page.bringToFront();
}

export async function openVaultTab(entry: PortalCredentials) {
  if (process.env.PORTAL_AUTOMATION_ENABLED === 'false' || process.env.PORTAL_AUTOMATION_HEADLESS === 'true') {
    return { status: 'failed', message: 'Enable visible portal automation on the local API.' };
  }
  const browser = await chromium.launch({
    headless: false, executablePath: process.env.PORTAL_CHROMIUM_PATH || undefined,
  });
  const page = await browser.newPage({ viewport: null }).catch(async (error) => {
    await browser.close();
    throw error;
  });
  page.once('close', () => void browser.close().catch(() => undefined));
  try {
    await fillVaultTab(page, entry);
    return { status: 'filled', message: 'Credentials filled. Complete verification and sign in in the portal tab.' };
  } catch {
    // Playwright errors can include fill values. Never forward them to logs or the client.
    return { status: 'failed', message: page.isClosed() ? 'Portal tab closed.' :
      'Autofill could not finish. Check the portal tab for a loading error, invalid user ID or verification step.' };
  }
}
