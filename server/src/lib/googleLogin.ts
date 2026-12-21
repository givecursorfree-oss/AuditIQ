import { getEnv } from './env.js';

export function workspaceIdentity(
  payload: { email?: string; email_verified?: boolean; hd?: string; nonce?: string; sub?: string },
  nonce: string
) {
  const email = payload.email?.toLowerCase();
  if (!nonce || !payload.sub || payload.nonce !== nonce || !payload.email_verified ||
      !email || payload.sub.length > 191) return null;
  return { email, subject: payload.sub };
}

export async function verifyWorkspaceLogin(credential: string, nonce: string) {
  const { GOOGLE_CLIENT_ID: audience } = getEnv();
  if (!audience || !nonce) return null;
  const { google } = await import('googleapis');
  const client = new google.auth.OAuth2(audience);
  const ticket = await client.verifyIdToken({ idToken: credential, audience });
  const payload = ticket.getPayload();
  return payload ? workspaceIdentity(payload, nonce) : null;
}
