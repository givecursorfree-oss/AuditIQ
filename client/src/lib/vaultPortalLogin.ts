import api from '../services/api';
import { resolveApiBaseUrl } from './apiBase';

const storeId = String(import.meta.env.VITE_AUDITIQ_EXTENSION_ID || '').trim();
export const installUrl = /^[a-p]{32}$/.test(storeId)
  ? 'https://chromewebstore.google.com/detail/' + storeId : null;

type ExtensionRuntime = {
  sendMessage(id: string, payload: object): Promise<{ connected?: boolean; opened?: boolean }>;
};
function messageExtension(payload: object) {
  const runtime = (window as Window & { chrome?: { runtime?: ExtensionRuntime } }).chrome?.runtime;
  return runtime?.sendMessage(storeId, payload);
}

export async function extensionStatus() {
  if (installUrl) {
    try {
      if ((await messageExtension({ type: 'ping' }))?.connected) return 'connected';
    } catch { /* Chrome rejects messages to missing or disabled extensions. */ }
  }
  const legacy = document.documentElement.dataset.auditiqExtension;
  return legacy === '3' ? 'legacy' : legacy ? 'outdated' : 'missing';
}

export type AutoLoginPortal = 'GST' | 'Income_Tax' | 'TRACES' | 'MCA' | 'EPF';

export interface VaultPortalEntry {
  id: string;
  clientId: string;
  portalName: string;
  username?: string;
}

const MANUAL_PORTAL_URLS: Record<string, string> = {
  GST: 'https://services.gst.gov.in/services/login',
  'Income Tax': 'https://eportal.incometax.gov.in/iec/foservices/#/login',
  IT: 'https://eportal.incometax.gov.in/iec/foservices/#/login',
  TRACES: 'https://www.tdscpc.gov.in/app/login.xhtml',
  TAN: 'https://www.tdscpc.gov.in/app/login.xhtml',
  MCA: 'https://www.mca.gov.in/content/mca/global/en/foportal/fologin.html',
  EPF: 'https://unifiedportal-emp.epfindia.gov.in',
};

export function resolveAutoLoginPortal(portalName: string): AutoLoginPortal | null {
  if (portalName === 'GST' || portalName === 'MCA' || portalName === 'EPF') return portalName;
  if (portalName.toLowerCase().includes('income') || portalName === 'IT') return 'Income_Tax';
  if (portalName === 'TRACES' || portalName === 'TAN') return 'TRACES';
  return null;
}

/** Guess which government portal fits this engagement (GST return, ITR, TDS, etc.). */
export function suggestPortalName(engagementType: string): string | null {
  const t = engagementType.toLowerCase();
  if (t.includes('gst') || t.includes('gstr')) return 'GST';
  if (t.includes('tds') || t.includes('traces') || t.includes('tan')) return 'TRACES';
  if (t.includes('income') || t.includes('itr') || t.includes('tax')) return 'Income Tax';
  return null;
}

export function matchVaultEntry(
  entries: VaultPortalEntry[],
  portalName: string
): VaultPortalEntry | undefined {
  const exact = entries.find((e) => e.portalName === portalName);
  if (exact) return exact;
  const auto = resolveAutoLoginPortal(portalName);
  if (!auto) return undefined;
  return entries.find((e) => resolveAutoLoginPortal(e.portalName) === auto);
}

type PortalLoginResponse = {
  status: string;
  message?: string;
  dashboardUrl?: string;
};

export async function openVaultPortalLogin(entry: VaultPortalEntry): Promise<string> {
  const portal = resolveAutoLoginPortal(entry.portalName);
  const apiBase = new URL(resolveApiBaseUrl(), window.location.origin);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(apiBase.hostname);
  if (portal && (!local || !['GST', 'Income_Tax'].includes(portal))) {
    const status = await extensionStatus();
    if (status !== 'connected' && status !== 'legacy') {
      throw new Error('Install or update the AuditIQ Portal Login extension and reload this page to autofill from the hosted vault.');
    }
    const { data } = await api.post<{ token: string; loginUrl: string }>('/portals/handoff', {
      portal, clientId: entry.clientId, vaultEntryId: entry.id,
    });
    if (status === 'connected') {
      const result = await messageExtension({ type: 'open', token: data.token, portal });
      if (!result?.opened) throw new Error('Chrome could not open the portal. Check the extension and retry.');
      return entry.portalName + ' opened. Complete verification in the portal tab.';
    }
    window.postMessage({
      type: 'AUDITIQ_PORTAL_LOGIN', token: data.token, url: data.loginUrl,
      apiBase: apiBase.href,
    }, window.location.origin);
    return `${entry.portalName} requested. Complete verification in the portal tab.`;
  }
  if (!portal) {
    const url = MANUAL_PORTAL_URLS[entry.portalName];
    if (url) {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
    try {
      const reveal = await api.get<{ password: string }>(`/vault/${entry.id}/reveal`);
      const blob = `${entry.username ?? ''}\t${reveal.data.password}`.trim();
      if (blob) await navigator.clipboard.writeText(blob);
      return url
        ? `${entry.portalName} login opened. Username and password copied to clipboard.`
        : `${entry.portalName}: username and password copied. Open the portal site manually.`;
    } catch {
      return url
        ? `${entry.portalName} login opened. Copy credentials from Password Vault.`
        : `Copy credentials for ${entry.portalName} from Password Vault.`;
    }
  }

  const r = await api.post<PortalLoginResponse>('/portals/login', {
    portal,
    clientId: entry.clientId,
    vaultEntryId: entry.id,
    interactive: true,
  }, { timeout: 95000 });
  const data = r.data;
  if (data.status === 'filled') return data.message || 'Complete login in the portal tab.';
  if (data.status === 'logged_in') {
    if (data.dashboardUrl) window.open(data.dashboardUrl, '_blank', 'noopener,noreferrer');
    return data.message || `${entry.portalName} opened.`;
  }
  if (data.status === 'captcha_required' || data.status === 'mfa_required') {
    return data.message || 'Complete captcha or OTP in the browser window.';
  }
  throw new Error(data.message || `Login status: ${data.status}`);
}
