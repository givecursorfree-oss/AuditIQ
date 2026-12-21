import { getEnv } from './env.js';

export function workspaceIdentity(
  payload: { email?: string; email_verified?: boolean; hd?: string; nonce?: string; sub?: string },
  nonce: string, domain: string
) {
  const email = payload.email?.toLowerCase();
  if (!nonce || !domain || !payload.sub || payload.nonce !== nonce || !payload.email_verified ||
      payload.hd?.toLowerCase() !== domain || !email?.endsWith('@' + domain)) return null;
  return { email, subject: payload.sub };
}

export async function verifyWorkspaceLogin(credential: string, nonce: string) {
  const { GOOGLE_CLIENT_ID: audience, GOOGLE_WORKSPACE_DOMAIN: domain } = getEnv();
  if (!audience || !domain || !nonce) return null;
  const { google } = await import('googleapis');
  const client = new google.auth.OAuth2(audience);
  const ticket = await client.verifyIdToken({ idToken: credential, audience });
  const payload = ticket.getPayload();
  return payload ? workspaceIdentity(payload, nonce, domain.toLowerCase()) : null;
}
