export interface TextPiece {
  text: string;
  /** Set on a piece that is a web address. */
  url?: string;
}

const ADDRESS = /\bhttps?:\/\/[^\s<>"']{4,2000}/gi;
/** What follows an address in a sentence and is not part of it. */
const TAIL = /[.,;:!?)\]}…]+$/u;

/** Cuts a text into plain pieces and web addresses, in order. Only http(s) is ever a link. */
export function linkPieces(text: string): TextPiece[] {
  const found: TextPiece[] = [];
  let at = 0;
  for (const match of text.matchAll(ADDRESS)) {
    const url = match[0].replace(TAIL, '');
    if (match.index > at) found.push({ text: text.slice(at, match.index) });
    found.push({ text: url, url });
    at = match.index + url.length;
  }
  if (at < text.length) found.push({ text: text.slice(at) });
  return found;
}
