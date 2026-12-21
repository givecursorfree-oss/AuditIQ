import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import express from 'express';
import { issueAccessToken } from '../../lib/sessionCookies.js';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';

const { prisma } = vi.hoisted(() => ({
  prisma: {
    user: { findUnique: vi.fn(), update: vi.fn() },
    role: { findUnique: vi.fn() },
    auditLog: { create: vi.fn() },
  },
}));
vi.mock('../../index.js', () => ({ prisma }));
vi.mock('../../lib/prisma.js', () => ({ default: prisma }));
vi.mock('../../lib/env.js', () => ({ getEnv: () => ({ JWT_SECRET: 'test-key' }) }));

import router from '../admin.js';

let server: ReturnType<ReturnType<typeof express>['listen']>;
let base: string;

beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use('/api/admin', router);
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/admin`;
});
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));
beforeEach(() => {
  vi.resetAllMocks();
  prisma.user.findUnique.mockImplementation(async ({ where: { id } }) => ({
    id, email: `${id}@example.test`, isActive: true, mustChangePassword: false,
    role: id === 'hr' ? 'HR' : id === 'manager' ? 'Manager' : id === 'partner' ? 'Partner' : 'Staff',
    firmId: id === 'other-firm' ? 'another-firm' : 'firm',
  }));
  prisma.user.update.mockResolvedValue({ id: 'employee', isActive: false });
  prisma.role.findUnique.mockResolvedValue({ name: 'Partner', isActive: true, firmSettings: [] });
});

function update(actor: string, target: string, body: object) {
  return fetch(`${base}/users/${target}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${issueAccessToken(actor)}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

it.each([
  ['manager', 'employee', { isActive: false }, 403],
  ['hr', 'hr', { isActive: false }, 403],
  ['hr', 'partner', { isActive: false }, 403],
  ['hr', 'employee', { roleId: 'partner-role' }, 403],
  ['hr', 'other-firm', { isActive: false }, 404],
])('rejects disallowed account changes by %s for %s', async (actor, target, body, status) => {
  expect((await update(actor, target, body)).status).toBe(status);
  expect(prisma.user.update).not.toHaveBeenCalled();
});

it('deactivates an employee in the same firm and clears the refresh session', async () => {
  expect((await update('hr', 'employee', { isActive: false })).status).toBe(200);
  expect(prisma.user.update).toHaveBeenCalledWith(expect.objectContaining({
    where: { id: 'employee' },
    data: expect.objectContaining({ isActive: false, refreshToken: null, refreshTokenHash: null, sessionStartedAt: null }),
  }));
  expect(prisma.auditLog.create).toHaveBeenCalledOnce();
});

it('rejects an existing admin session without MFA enrollment when the firm requires 2FA', async () => {
  prisma.user.findUnique.mockResolvedValueOnce({
    id: 'admin', role: 'Admin', isActive: true, twoFactorEnabled: false, firmId: 'firm', firm: { requireTwoFactor: true },
  });
  expect((await update('admin', 'employee', { isActive: true })).status).toBe(401);
  expect(prisma.user.update).not.toHaveBeenCalled();
});

it('accepts an admin session without MFA while the firm 2FA switch is off', async () => {
  prisma.user.findUnique.mockResolvedValueOnce({
    id: 'admin', role: 'Admin', isActive: true, twoFactorEnabled: false, mustChangePassword: false,
    firmId: 'firm', firm: { requireTwoFactor: false },
  }).mockResolvedValueOnce({ id: 'employee', role: 'Staff', isActive: false, firmId: 'firm' });
  prisma.user.update.mockResolvedValueOnce({ id: 'employee', isActive: true });
  expect((await update('admin', 'employee', { isActive: true })).status).toBe(200);
});

it('lets an admin reactivate a same-firm employee without issuing a session', async () => {
  prisma.user.findUnique.mockResolvedValueOnce({
    id: 'admin', role: 'Admin', isActive: true, twoFactorEnabled: true, mustChangePassword: false, firmId: 'firm',
  }).mockResolvedValueOnce({ id: 'employee', role: 'Staff', isActive: false, firmId: 'firm' });
  prisma.user.update.mockResolvedValueOnce({ id: 'employee', isActive: true });

  expect((await update('admin', 'employee', { isActive: true })).status).toBe(200);
  const [{ data }] = prisma.user.update.mock.calls[0];
  expect(data.isActive).toBe(true);
  expect(data).not.toHaveProperty('refreshTokenHash');
  expect(data).not.toHaveProperty('sessionStartedAt');
});
