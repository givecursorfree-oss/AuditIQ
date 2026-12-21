import { describe, it, expect } from 'vitest';
import { workspaceIdentity } from '../googleLogin.js';
import { buildSmtpTransportOptions } from '../emailService.js';

describe('Workspace identity restrictions', () => {
  const claims = { email: 'Staff@firm.test', hd: 'firm.test', email_verified: true, sub: 'subject1', nonce: 'nonce1' };
  it('normalizes the verified organization address and preserves the subject', () => {
    expect(workspaceIdentity(claims, 'nonce1')).toEqual({ email: 'staff@firm.test', subject: 'subject1' });
  });
  it.each([{ email_verified: false }, { sub: '' }, { nonce: 'old' },
    { email: '' }])('rejects invalid claims %j', change => {
    expect(workspaceIdentity({ ...claims, ...change }, 'nonce1')).toBeNull();
  });
  it('accepts a verified personal Google identity without a hosted domain', () => {
    expect(workspaceIdentity({ ...claims, hd: undefined, email: 'personal@gmail.com' }, 'nonce1')?.subject).toBe('subject1');
  });
  it('uses the OAuth refresh token instead of a legacy SMTP password', () => {
    const auth = buildSmtpTransportOptions({ SMTP_HOST: 'smtp.gmail.com', SMTP_PORT: 587,
      SMTP_USER: 'sender@firm.test', SMTP_PASSWORD: 'old', SMTP_OAUTH_REFRESH_TOKEN: 'refresh',
      GOOGLE_CLIENT_ID: 'client', GOOGLE_CLIENT_SECRET: 'secret' }).auth;
    expect(auth).toMatchObject({ type: 'OAuth2', refreshToken: 'refresh' });
    expect(auth).not.toHaveProperty('pass');
  });
});
