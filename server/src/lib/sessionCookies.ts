import type { Response } from 'express';
import jwt from 'jsonwebtoken';
import { getEnv, needsCrossSiteCookies } from './env.js';

const ACCESS_COOKIE = 'auditiq_token';
const REFRESH_COOKIE = 'auditiq_refresh';
const ACCESS_TOKEN_AUDIENCE = 'auditiq-access';

export function issueAccessToken(userId: string): string {
  return jwt.sign({ id: userId }, getEnv().JWT_SECRET, {
    algorithm: 'HS256',
    audience: ACCESS_TOKEN_AUDIENCE,
    expiresIn: '15m',
  });
}

export function verifyAccessToken(token: string): { id: string } {
  const claims = jwt.verify(token, getEnv().JWT_SECRET, {
    algorithms: ['HS256'],
    audience: ACCESS_TOKEN_AUDIENCE,
  });
  if (typeof claims === 'string' || typeof claims.id !== 'string' || !claims.id ||
      typeof claims.exp !== 'number' || claims.scope !== undefined || claims.typ !== undefined) {
    throw new Error('Invalid access token');
  }
  return { id: claims.id };
}

/** Writes httpOnly access (+ optional refresh) cookies for the SPA. */
export function setTokensCookie(res: Response, accessToken: string, refreshToken?: string): void {
  const env = getEnv();
  const clientUrl = env.CLIENT_URL;
  const useSecure = clientUrl.startsWith('https://') || needsCrossSiteCookies(env);

  let sameSite: 'strict' | 'lax' | 'none' = 'lax';
  if (env.COOKIE_SAMESITE) {
    sameSite = env.COOKIE_SAMESITE;
  } else if (needsCrossSiteCookies(env)) {
    sameSite = 'none';
  } else {
    try {
      const host = new URL(clientUrl).hostname;
      if (useSecure && host.endsWith('.vercel.app')) sameSite = 'none';
    } catch {
      if (useSecure) sameSite = 'none';
    }
  }
  if (sameSite === 'none' && !useSecure) {
    sameSite = 'lax';
  }

  const domain =
    sameSite === 'none' ? undefined : env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {};

  const base = {
    httpOnly: true as const,
    secure: useSecure || sameSite === 'none',
    sameSite,
    ...domain,
  };

  res.cookie(ACCESS_COOKIE, accessToken, {
    ...base,
    path: '/',
    maxAge: 15 * 60 * 1000,
  });
  if (refreshToken) {
    res.cookie(REFRESH_COOKIE, refreshToken, {
      ...base,
      path: '/api/auth/refresh',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
  }
}
