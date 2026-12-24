import { describe, expect, it } from 'vitest';
import { readyToSell } from './logic';

const photo = { uri: 'file:///a.jpg', name: 'a.jpg', mimeType: 'image/jpeg', sizeBytes: 1000 };

describe('selling something', () => {
  it('is ready with a photo, a name and a price of at least Rs 300', () => {
    expect(readyToSell({ title: ' Denim jacket ', price: '1,200', photo })).toEqual({
      title: 'Denim jacket',
      priceMinor: 120_000,
      photo,
    });
    expect(readyToSell({ title: 'Denim jacket', price: '300', photo })).not.toBeNull();
  });

  it('waits for what is missing or wrong', () => {
    expect(readyToSell({ title: 'Denim jacket', price: '1200', photo: null })).toBeNull();
    expect(readyToSell({ title: 'ab', price: '1200', photo })).toBeNull();
    for (const price of ['', '299', 'free', '20000000'])
      expect(readyToSell({ title: 'Denim jacket', price, photo })).toBeNull();
  });
});
