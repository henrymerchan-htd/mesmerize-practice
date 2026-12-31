/**
 * Did the EHR grant what we need? Accepts SMART v2 (".rs") and v1 (".read") spellings,
 * and wildcards ("patient/*.read"), because sandboxes differ.
 */
export function hasScope(granted: string[], required: string): boolean {
  if (granted.includes(required)) return true;
  const m = /^(patient|user|system)\/([A-Za-z*]+)\.(.+)$/.exec(required);
  if (!m) return false;
  const [, ctx, resource, perms] = m;
  const needsRead = /[rs]/.test(perms) || perms === 'read';
  return granted.some((g) => {
    const gm = /^(patient|user|system)\/([A-Za-z*]+)\.(.+)$/.exec(g);
    if (!gm || gm[1] !== ctx || (gm[2] !== resource && gm[2] !== '*')) return false;
    const gp = gm[3];
    return gp === '*' || (needsRead && (gp === 'read' || /r/.test(gp)));
  });
}

export function missingScopes(granted: string[], required: string[]): string[] {
  return required.filter((r) => !hasScope(granted, r));
}
