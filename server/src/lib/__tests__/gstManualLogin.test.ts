import { afterEach, expect, it, vi } from 'vitest';
import { runWithPortalSession } from '../portalAutomation.js';

const launch = vi.hoisted(() => vi.fn());
vi.mock('playwright', () => ({ chromium: { launch } }));
vi.mock('../paddleOcr.js', () => ({ isPaddleOcrReachable: async () => false, solveGstCaptcha: async () => null }));
afterEach(() => { vi.unstubAllEnvs(); });

it.each(['manual', 'headless', 'timeout'])('gates GST retrieval in %s mode', async mode => {
  vi.stubEnv('PORTAL_AUTOMATION_ENABLED', 'true');
  vi.stubEnv('PORTAL_AUTOMATION_HEADLESS', String(mode === 'headless'));
  let authenticated = false;
  const fill = vi.fn();
  const page = {
    goto: vi.fn(), waitForTimeout: vi.fn(), on: vi.fn(), exposeFunction: vi.fn(), evaluate: vi.fn(),
    url: () => 'https://services.gst.gov.in/services/' + (authenticated ? 'auth/dashboard' : 'login'),
    locator: () => ({
      first: () => ({ waitFor: vi.fn(), fill }),
      innerText: async () => authenticated ? 'Logout' : 'Enter characters',
    }),
    waitForURL: async () => {
      if (mode === 'timeout') throw Object.assign(new Error(), { name: 'TimeoutError' });
      authenticated = true;
    },
  };
  const close = vi.fn(async () => {});
  launch.mockResolvedValueOnce({ newContext: async () => ({ newPage: async () => page }), close });
  const retrieve = vi.fn(async () => [1]);
  const result = await runWithPortalSession({
    portal: 'GST', clientId: 'test', username: 'test', password: 'test',
  }, retrieve);
  expect(result.status).toBe(mode === 'manual' ? 'logged_in' : 'captcha_required');
  expect(fill).toHaveBeenCalledTimes(mode === 'headless' ? 0 : 2);
  expect(retrieve).toHaveBeenCalledTimes(mode === 'manual' ? 1 : 0);
  expect(close).toHaveBeenCalledOnce();
});
