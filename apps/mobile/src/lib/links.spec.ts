import { describe, expect, it } from 'vitest';
import { linkPieces } from './links';

describe('linkPieces', () => {
  it('leaves a text without addresses alone', () => {
    expect(linkPieces('See you at 5.')).toEqual([{ text: 'See you at 5.' }]);
    expect(linkPieces('')).toEqual([]);
  });
  it('finds every address and keeps the words around them', () => {
    expect(linkPieces('One https://a.example/x, two (http://b.example)!')).toEqual([
      { text: 'One ' },
      { text: 'https://a.example/x', url: 'https://a.example/x' },
      { text: ', two (' },
      { text: 'http://b.example', url: 'http://b.example' },
      { text: ')!' },
    ]);
  });
  it('makes a link of nothing but web addresses', () => {
    expect(linkPieces('javascript:alert(1) tel:123 a.example')).toHaveLength(1);
  });
});
