import api from '../services/api';
import { resolveApiBaseUrl } from './apiBase';

/** Must match extension/auditiq-portal/manifest.json "version". */
const EXTENSION_VERSION = '2.0.0';
const storeId = String(import.meta.env.VITE_AUDITIQ_EXTENSION_ID || '').trim();
/** Chrome Web Store listing once published; until then the unpacked ZIP served from /public. */
export const extensionInstallUrl = /^[a-p]{32}$/.test(storeId)
  ? `https://chromewebstore.google.com/detail/${storeId}`
  : '/auditiq-portal.zip';
export const isZipInstall = extensionInstallUrl.endsWith('.zip');

export type ExtensionStatus = 'connected' | 'outdated' | 'missing';
export function extensionStatus(): ExtensionStatus {
  const v = document.documentElement.dataset.auditiqExtension;
  return v === EXTENSION_VERSION ? 'connected' : v ? 'outdated' : 'missing';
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
  TRACES: 'https://traces.tdscpc.gov.in/',
  TAN: 'https://traces.tdscpc.gov.in/',
  MCA: 'https://www.mca.gov.in/content/mca/global/en/home.html',
  EPF: 'https://unifiedportal-emp.epfindia.gov.in/epfo/',
};

export function resolveAutoLoginPortal(portalName: string): AutoLoginPortal | null {
  if (portalName === 'GST' || portalName === 'MCA' || portalName === 'EPF') return portalName;
  if (portalName.toLowerCase().includes('income') || portalName === 'IT') return 'Income_Tax';
  if (portalName === 'TRACES' || portalName === 'TAN') return 'TRACES';
  return null;
}

/** Portals the extension fills itself. TRACES and MCA moved to multi-step login pages, so they open with credentials copied. */
const EXTENSION_AUTOFILL = new Set<AutoLoginPortal>(['GST', 'Income_Tax', 'EPF']);

export const canOpenPortal = (portalName: string) => Boolean(MANUAL_PORTAL_URLS[portalName]);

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

/** Opens the portal in a new tab. With the extension it autofills (and solves the GST CAPTCHA); without it, credentials are copied. */
export async function openVaultPortalLogin(entry: VaultPortalEntry): Promise<string> {
  const portal = resolveAutoLoginPortal(entry.portalName);
  if (portal && EXTENSION_AUTOFILL.has(portal) && extensionStatus() === 'connected') {
    const { data } = await api.post<{ token: string }>('/portals/handoff', {
      portal, clientId: entry.clientId, vaultEntryId: entry.id,
    });
    window.postMessage({
      type: 'AUDITIQ_PORTAL_LOGIN', token: data.token, portal,
      apiBase: new URL(resolveApiBaseUrl(), window.location.origin).href,
    }, window.location.origin);
    return `${entry.portalName} opened in a new tab.`;
  }
  // Open before any await so the browser does not treat it as a blocked popup.
  const url = MANUAL_PORTAL_URLS[entry.portalName];
  if (url) window.open(url, '_blank', 'noopener,noreferrer');
  try {
    const reveal = await api.get<{ password: string }>(`/vault/${entry.id}/reveal`);
    const blob = `${entry.username ?? ''}\t${reveal.data.password}`.trim();
    if (blob) await navigator.clipboard.writeText(blob);
    return url
      ? `${entry.portalName} opened. Username and password copied.`
      : `${entry.portalName}: username and password copied.`;
  } catch {
    return url ? `${entry.portalName} opened.` : `Copy credentials for ${entry.portalName} from Password Vault.`;
  }
}
