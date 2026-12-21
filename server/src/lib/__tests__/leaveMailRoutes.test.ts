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
vi.mock('../leaveDecision.js', async (importOriginal) => ({
  ...await importOriginal<typeof import('../leaveDecision.js')>(),
  applyLeaveDecision: applyLeave,
}));
vi.mock('../compOffMail.js', () => ({
  applyCompOffMailDecision: applyCompOff,
  verifyCompOffMailToken: (token: string) => token === 'signed.comp.off'
    ? { userId: 'reviewer', requestId: 'request', action: 'reject' }
    : null,
}));

import { issueAccessToken, verifyAccessToken } from '../sessionCookies.js';
import { signLeaveMailToken } from '../leaveMailAction.js';
import router from '../../routes/leaveMailAction.js';

describe('session token purpose', () => {
  it('accepts issued session tokens', () => {
    expect(verifyAccessToken(issueAccessToken('reviewer'))).toEqual({ id: 'reviewer' });
  });

  it('rejects pre-authentication and email action tokens', () => {
    const challenge = jwt.sign({ id: 'reviewer', scope: '2fa-pending' }, 'test-signing-key', { expiresIn: '5m' });
    const action = jwt.sign({ id: 'reviewer', typ: 'leave_action' }, 'test-signing-key', { expiresIn: '5m' });
    expect(() => verifyAccessToken(challenge)).toThrow();
    expect(() => verifyAccessToken(action)).toThrow();
  });
});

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

  it('requires a signed-in reviewer for comp-off decisions', async () => {
    const token = 'signed.comp.off';
    const url = `${base}/comp-off`;
    const confirmation = await fetch(`${url}?token=${encodeURIComponent(token)}`);
    expect(confirmation.status).toBe(200);
    expect(confirmation.headers.get('cache-control')).toBe('no-store');
    expect(confirmation.headers.has('set-cookie')).toBe(false);
    expect(await confirmation.text()).toContain('method="post"');

    const submit = (userId?: string) => fetch(url, {
      method: 'POST',
      redirect: 'manual',
      headers: userId ? {
        Cookie: `auditiq_token=${issueAccessToken(userId)}`,
      } : {},
      body: new URLSearchParams({ token }),
    });
    expect((await submit()).status).toBe(401);
    expect((await submit('other-user')).status).toBe(403);
    expect(applyLeave).not.toHaveBeenCalled();
    expect(applyCompOff).not.toHaveBeenCalled();

    const result = await submit('reviewer');
    expect(result.status).toBe(303);
    expect(result.headers.get('location')).toContain('mailDone=comp-off-rejected');
    expect(applyCompOff).toHaveBeenCalledOnce();
  });

  it('records manager approval from a signed email confirmation without a portal session', async () => {
    const token = signLeaveMailToken({ userId: 'reviewer', leaveId: 'request', action: 'approve' });
    const url = `${base}/action`;
    const confirmation = await fetch(`${url}?token=${encodeURIComponent(token)}`);
    expect(confirmation.status).toBe(200);
    expect(await confirmation.text()).toContain('method="post"');
    expect(applyLeave).not.toHaveBeenCalled();

    const result = await fetch(url, { method: 'POST', body: new URLSearchParams({ token }) });
    expect(result.status).toBe(200);
    expect(result.headers.has('set-cookie')).toBe(false);
    expect(await result.text()).toContain('awaiting final sanction');
    expect(applyLeave).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      actorId: 'reviewer', actorFirmId: 'firm', leaveId: 'request', status: 'Manager Approved',
    }));
  });

  it('blocks invalid approval links, inactive reviewers, and unauthenticated rejection', async () => {
    const submit = (token: string) => fetch(`${base}/action`, {
      method: 'POST', body: new URLSearchParams({ token }),
    });
    const approval = signLeaveMailToken({ userId: 'reviewer', leaveId: 'request', action: 'approve' });
    expect((await submit(`${approval}invalid`)).status).toBe(400);

    findUser.mockResolvedValueOnce({ id: 'reviewer', role: 'Manager', firmId: 'firm', isActive: false });
    expect((await submit(approval)).status).toBe(403);

    const rejection = signLeaveMailToken({ userId: 'reviewer', leaveId: 'request', action: 'reject' });
    expect((await submit(rejection)).status).toBe(401);
    expect(applyLeave).not.toHaveBeenCalled();
  });
});
