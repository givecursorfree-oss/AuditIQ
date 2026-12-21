import fs from 'fs/promises';
import path from 'path';
import { getEnv } from './env.js';
import logger from './logger.js';

export const FINANCIAL_YEAR_PATTERN = /^(?:(?:FY|AY) ?)?\d{4}(?: *[-–] *(?:\d{2}|\d{4}))?$/i;

const STANDARD_SUBFOLDERS = ['Audit', 'GST', 'Income Tax', 'Correspondence'] as const;

function safeSlug(name: string): string {
  // Allow letters, digits, spaces, hyphens, ampersand; strip everything else.
  return name.replace(/[^a-zA-Z0-9 &-]/g, '').replace(/\s+/g, ' ').trim() || 'Client';
}

export function isWithinDirectory(directory: string, filePath: string): boolean {
  const relative = path.relative(directory, filePath);
  return Boolean(relative && relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative));
}

export function clientYearDirectory(clientName: string, year: string | number): string {
  const segment = String(year).trim();
  if (!FINANCIAL_YEAR_PATTERN.test(segment)) throw new Error('Invalid financial year');
  const root = path.resolve(getEnv().CLIENT_STORAGE_ROOT);
  const folder = path.resolve(root, safeSlug(clientName), segment);
  if (!isWithinDirectory(root, folder)) {
    throw new Error('Client directory must be within the storage root');
  }
  return folder;
}

/**
 * Creates the standard folder layout for a client and returns the absolute root path.
 *   <storageRoot>/<ClientName>/<Year>/{Audit,GST,Income Tax,Correspondence}
 *
 * Idempotent: existing folders are left untouched.
 */
export async function provisionClientFolders(
  clientName: string,
  year: string | number = new Date().getFullYear()
): Promise<string> {
  const clientFolder = clientYearDirectory(clientName, year);

  await fs.mkdir(clientFolder, { recursive: true });
  for (const sub of STANDARD_SUBFOLDERS) {
    await fs.mkdir(path.join(clientFolder, sub), { recursive: true });
  }

  logger.info('Provisioned client folder structure', { clientName, year, path: clientFolder });
  return clientFolder;
}

export function listStandardSubfolders(): readonly string[] {
  return STANDARD_SUBFOLDERS;
}
