/** Digits and signs that stand in for letters: "id1ot", "$tupid". */
const STAND_INS: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '@': 'a',
  $: 's',
};

/** Lower case, without accents, Arabic vowel signs, stretched lines and invisible characters. */
const simplify = (text: string) =>
  text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f\u0640\u064b-\u065f\u0670\u200b-\u200f\u2060\ufeff]/g, '')
    .toLowerCase();

const words = (text: string, letters: RegExp) => (text.match(letters) ?? []).join(' ');
const plainWords = (text: string) => words(text, /[\p{L}\p{N}]+/gu);

/** The ways a text can be read: as written, with stand-ins as letters, and with stretched letters let go. */
function readings(text: string): Set<string> {
  const simple = simplify(text);
  const spelled = words(simple, /[\p{L}\p{N}@$]+/gu).replace(/\S*\p{L}\S*/gu, (word) =>
    word.replace(/[013457@$]/g, (sign) => STAND_INS[sign]!),
  );
  return new Set(
    [plainWords(simple), spelled].flatMap((read) => [
      read,
      // Two spellings, because "Niger" is a country: a double letter is never taken for a single one.
      read.replace(/(\p{L})\1{2,}/gu, '$1'),
      read.replace(/(\p{L})\1{2,}/gu, '$1$1'),
    ]),
  );
}

/**
 * Says whether a text contains one of the entries: a word ("idiot"), the beginning of one ("idiot*")
 * or several in a row ("go away"). Whole words only, so that a town or a name that happens to
 * contain one is left alone.
 */
export function wordFilter(entries: readonly string[]): (text: string) => boolean {
  const patterns = entries.flatMap((entry) => {
    const read = plainWords(simplify(entry));
    return read ? [entry.trimEnd().endsWith('*') ? `${read}[^ ]*` : read] : [];
  });
  if (patterns.length === 0) return () => false;
  // Only letters, digits and spaces are left of the entries: nothing to escape.
  const blocked = new RegExp(`(?:^| )(?:${patterns.join('|')})(?: |$)`, 'u');
  return (text) => [...readings(text)].some((read) => blocked.test(read));
}
