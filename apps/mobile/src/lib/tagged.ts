/** A piece of a sentence; `tag` names the part it stands for ("terms"), if any. */
export interface Piece {
  text: string;
  tag?: string;
}

/** Cuts "Read our <terms>Terms</terms>." into pieces, so that each language puts its links where it needs. */
export function pieces(sentence: string): Piece[] {
  const found: Piece[] = [];
  let at = 0;
  for (const match of sentence.matchAll(/<(\w+)>(.*?)<\/\1>/g)) {
    if (match.index > at) found.push({ text: sentence.slice(at, match.index) });
    found.push({ text: match[2]!, tag: match[1]! });
    at = match.index + match[0].length;
  }
  if (at < sentence.length) found.push({ text: sentence.slice(at) });
  return found;
}

export const plain = (sentence: string): string =>
  pieces(sentence)
    .map((piece) => piece.text)
    .join('');
