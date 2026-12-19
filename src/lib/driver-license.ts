import { US_STATES, US_TERRITORIES } from './us-geography';

/** Fleet licence issuing state: blank stays "not recorded"; anything else must be a real two-letter U.S. state, D.C. or territory code. */
export function licenseStateValue(v: string | null | undefined): string | null {
  const code = (v ?? '').trim().toUpperCase();
  if (!code) return null;
  if (![...US_STATES, ...US_TERRITORIES].some(s => s.code === code)) throw new Error('Choose a valid license issuing state.');
  return code;
}

export type OwnLicenseFile = { document_id: string; workspace_id: string; storage_path: string; file_name: string; content_type: string };
export type OwnLicenseDeps = {
  /** Server-only lookup: answers only for this user's own connected driver record and its current licence document. */
  lookup: (userId: string, driverId: string, documentId: string) => Promise<OwnLicenseFile | null>;
  /** Short-lived link from the private bucket. */
  sign: (path: string) => Promise<string | null>;
  dropbox: (file: OwnLicenseFile, driverId: string) => Promise<{ base64: string; contentType: string; fileName: string }>;
};
export const LICENSE_UNAVAILABLE = 'License file unavailable.';
/** Opens the signed-in driver's own current licence file. Every refusal reads the same, so it never reveals whether another driver's file exists. */
export async function openOwnLicense(deps: OwnLicenseDeps, input: { userId: string | null | undefined; driverId: string; documentId: string }) {
  if (!input.userId) throw new Error(LICENSE_UNAVAILABLE);
  const file = await deps.lookup(input.userId, input.driverId, input.documentId);
  if (!file || file.document_id !== input.documentId || !file.storage_path.startsWith(`${input.driverId}/`)) throw new Error(LICENSE_UNAVAILABLE);
  if (file.storage_path.startsWith(`${input.driverId}/dropbox-`)) return deps.dropbox(file, input.driverId);
  const url = await deps.sign(file.storage_path);
  if (!url) throw new Error(LICENSE_UNAVAILABLE);
  return { url };
}
