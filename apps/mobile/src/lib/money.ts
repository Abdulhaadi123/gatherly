/** "Rs 1,000" or "Rs 1,000.50" from an amount in paisa. */
export function rupees(minor: number): string {
  const value = Math.round(minor) / 100;
  const digits = Number.isInteger(value) ? 0 : 2;
  return `Rs ${value.toLocaleString('en-PK', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

/** What somebody typed ("1,500" or "1500.50") in paisa, or null when it is not an amount. */
export function toMinor(typed: string): number | null {
  const plain = typed.replace(/[\s,]/g, '');
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(plain)) return null;
  return Math.round(Number(plain) * 100);
}
