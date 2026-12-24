export const CODE_LENGTH = 8;

/** The letters and digits of what was typed or pasted, without dashes, spaces or anything after. */
export const cleanCode = (typed: string): string =>
  typed
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, CODE_LENGTH);

/** "ABCDEFGH" as "ABCD-EFGH": two halves are easier to read out and to type. */
export function showCode(typed: string): string {
  const code = cleanCode(typed);
  return code.length > 4 ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
}
