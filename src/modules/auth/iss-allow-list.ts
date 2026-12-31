/**
 * Is this `iss` one we trust?
 * Entries match exactly, or as a prefix when they end with "*".
 * The SMART launcher puts settings inside its iss (…/v/r4/sim/<encoded>/fhir), so practice uses a prefix.
 * Real app: exact Athena URLs only (production + preview).
 */
export function isAllowedIss(iss: string, allowList: string[]): boolean {
  let url: URL;
  try {
    url = new URL(iss);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:') return false;
  const normalized = iss.replace(/\/$/, '');
  return allowList.some((entry) =>
    entry.endsWith('*') ? normalized.startsWith(entry.slice(0, -1)) : normalized === entry.replace(/\/$/, ''),
  );
}
