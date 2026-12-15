/** Compares dotted versions ("1.10.0" > "1.9.2"). Missing parts count as 0. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map((n) => Number.parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => Number.parseInt(n, 10) || 0);
  const length = Math.max(pa.length, pb.length);
  for (let i = 0; i < length; i += 1) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff < 0 ? -1 : 1;
  }
  return 0;
}

/** Force-update gate: is this build at or above the minimum the server allows? */
export function isVersionSupported(current: string, minimum: string): boolean {
  return compareVersions(current, minimum) >= 0;
}
