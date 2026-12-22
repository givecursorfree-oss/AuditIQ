import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import express from 'express';
import { issueAccessToken } from '../../lib/sessionCookies.js';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';

const { prisma } = vi.hoisted(() => ({
  prisma: {
    user: { findUnique: vi.fn(async () => ({ id: 'mgr', role: 'Partner', isActive: true, twoFactorEnabled: true, mustChangePassword: false, firmId: 'firm' })) },
    client: { findFirst: vi.fn(async () => ({ id: 'c1' })) },
    passwordVaultEntry: { findFirst: vi.fn(async () => ({ id: 'v1', portalName: 'GST', username: 'gstuser', passwordEnc: 'enc', client: { gstin: null, pan: null } })) },
    vaultAccessLog: { create: vi.fn(async () => ({})) },
  },
}));
vi.mock('../../index.js', () => ({ prisma }));
vi.mock('../../lib/prisma.js', () => ({ default: prisma }));
vi.mock('../../lib/env.js', () => ({ getEnv: () => ({ JWT_SECRET: 'test-key' }) }));
vi.mock('../../lib/portalCredentials.js', async (importOriginal) => ({
  ...(await importOriginal<object>()), loadPortalCredentials: async () => null,
}));
vi.mock('../../lib/vaultCrypto.js', () => ({ decryptSecret: () => 'secret' }));
vi.mock('../../lib/paddleOcr.js', () => ({ solveGstCaptcha: async () => '123456' }));

import router, { portalHandoffRouter } from '../portals.js';

let server: ReturnType<ReturnType<typeof express>['listen']>;
let base: string;
beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use('/api/portal-handoff', portalHandoffRouter);
  app.use('/api/portals', router);
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

const post = (url: string, body: object, auth = false) => fetch(base + url, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: `Bearer ${issueAccessToken('mgr')}` } : {}) },
  body: JSON.stringify(body),
});

it('issues a one-time GST handoff the extension can redeem once and use for CAPTCHAs', async () => {
  const issued = await post('/portals/handoff', { portal: 'GST', clientId: 'c1', vaultEntryId: 'v1' }, true);
  expect(issued.status).toBe(200);
  const { token } = await issued.json();

  expect(await (await post('/portal-handoff/redeem', { token, portal: 'GST' })).json()).toEqual({ username: 'gstuser', password: 'secret' });
  expect((await post('/portal-handoff/redeem', { token, portal: 'GST' })).status).toBe(404);
  // After the credentials are taken, the same token still solves CAPTCHAs for that GST tab.
  expect(await (await post('/portal-handoff/captcha', { token, image: 'aGk=' })).json()).toEqual({ text: '123456' });
  expect((await post('/portal-handoff/captcha', { token: 'forged', image: 'aGk=' })).status).toBe(404);
  expect((await post('/portals/handoff', { portal: 'GST', clientId: 'c1' })).status).toBe(401);
});
