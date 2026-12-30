import { chromium } from 'playwright';

// Public page only. No stored browser state, credentials or form submissions.
const browser = await chromium.launch({ headless: true });
try {
  for (const url of ['https://www.gst.gov.in/', 'https://services.gst.gov.in/services/login']) {
    const start = Date.now();
    const page = await browser.newPage();
    try {
      const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 });
      if (!response?.ok() || new URL(page.url()).origin !== new URL(url).origin) {
        throw new Error('Unexpected response or redirect');
      }
      if (url.endsWith('/login')) {
        for (const selector of ['#username, input[name="username"]', 'input[type="password"]:visible']) {
          await page.locator(selector).first().waitFor({ state: 'visible', timeout: 15000 });
        }
      } else if (!/goods.*services tax|\bgst\b/i.test(await page.title())) {
        throw new Error('Unexpected homepage title');
      }
      console.log(url, response.status(), Date.now() - start, 'ms', await page.title());
    } catch (error) {
      console.error(url, Date.now() - start, 'ms', error.message);
      process.exitCode = 1;
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
