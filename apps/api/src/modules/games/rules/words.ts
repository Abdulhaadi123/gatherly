import { readFileSync } from 'node:fs';
import wordListPath from 'word-list';

const NEWLINE = 10;
let list: Buffer | null = null;

/**
 * Whether this is an English word. The list (274,000 sorted lines) stays one 3 MB block that is
 * searched by halving; a Set of the same words would take ten times the memory in every process.
 */
export function isWord(word: string): boolean {
  list ??= readFileSync(wordListPath);
  const wanted = Buffer.from(word.toLowerCase());
  let low = 0;
  let high = list.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    let start = middle;
    while (start > low && list[start - 1] !== NEWLINE) start -= 1;
    let end = middle;
    while (end < high && list[end] !== NEWLINE) end += 1;
    const order = wanted.compare(list, start, end);
    if (order === 0) return true;
    if (order < 0) high = start;
    else low = end + 1;
  }
  return false;
}
