import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import cookieParser from 'cookie-parser';
import express from 'express';
import jwt from 'jsonwebtoken';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const { applyLeave, applyCompOff, findUser, findLeave } = vi.hoisted(() => ({
  applyLeave: vi.fn(),
  applyCompOff: vi.fn(),
  findUser: vi.fn(),
  findLeave: vi.fn(),
}));

vi.mock('../env.js', () => ({
  getEnv: () => ({ JWT_SECRET: 'test-signing-key', CLIENT_URL: 'http://client.test' }),
}));
vi.mock('../prisma.js', () => ({
  default: { user: { findUnique: findUser }, leaveRequest: { findUnique: findLeave } },
}));
vi.mock('../leaveDecision.js', () => ({
  applyLeaveDecision: applyLeave,
  canManagerApproveLeave: () => true,
  resolveEmailApproveStatus: () => 'Approved',
}));
vi.mock('../compOffMail.js', () => ({
  applyCompOffMailDecision: applyCompOff,
  verifyCompOffMailToken: (token: string) => token === 'signed.comp.off'
    ? { userId: 'reviewer', requestId: 'request', action: 'reject' }
    : null,
}));

import { signLeaveMailToken } from '../leaveMailAction.js';
import router from '../../routes/leaveMailAction.js';

describe('emailed decision confirmation', () => {
  const app = express();
  app.use(cookieParser(), express.urlencoded({ extended: false }));
  app.use('/api/leave-mail', router);
  let server: ReturnType<typeof app.listen>;
  let base: string;

  beforeAll(async () => {
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/leave-mail`;
  });
  afterAll(async () => {
    await new Promise<void>((resolve, reject) => server.close((err) => err ? reject(err) : resolve()));
  });
  beforeEach(() => {
    vi.clearAllMocks();
    findUser.mockImplementation(async ({ where }) => ({
      id: where.id, isActive: true, mustChangePassword: false,
      role: 'Manager', email: 'reviewer@example.test', firmId: 'firm',
    }));
    findLeave.mockResolvedValue({ status: 'Pending' });
    applyLeave.mockResolvedValue({ ok: true });
    applyCompOff.mockResolvedValue({ ok: true });
  });

  it.each(['/action', '/comp-off'])('requires an explicit POST by the intended reviewer for %s', async (path) => {
    const token = path === '/action'
      ? signLeaveMailToken({ userId: 'reviewer', leaveId: 'request', action: 'approve' })
      : 'signed.comp.off';
    const url = `${base}${path}`;
    const confirmation = await fetch(`${url}?token=${encodeURIComponent(token)}`);
    expect(confirmation.status).toBe(200);
    expect(confirmation.headers.get('cache-control')).toBe('no-store');
    expect(confirmation.headers.has('set-cookie')).toBe(false);
    expect(await confirmation.text()).toContain('method="post"');

    const submit = (userId?: string) => fetch(url, {
      method: 'POST',
      redirect: 'manual',
      headers: userId ? {
        Cookie: `auditiq_token=${jwt.sign({ id: userId }, 'test-signing-key')}`,
      } : {},
      body: new URLSearchParams({ token }),
    });
    expect((await submit()).status).toBe(401);
    expect((await submit('other-user')).status).toBe(403);
    expect(applyLeave).not.toHaveBeenCalled();
    expect(applyCompOff).not.toHaveBeenCalled();

    const result = await submit('reviewer');
    expect(result.status).toBe(303);
    expect(result.headers.get('location')).toContain(
      path === '/action' ? 'mailDone=approved' : 'mailDone=comp-off-rejected'
    );
    expect(path === '/action' ? applyLeave : applyCompOff).toHaveBeenCalledOnce();
  });
});
