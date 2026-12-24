import { describe, expect, it } from 'vitest';
import { inOrder } from './in-order.js';

describe('inOrder', () => {
  it('puts rows in the order of the ids and leaves out what is gone', () => {
    const rows = [{ id: 'a' }, { id: 'c' }];
    expect(inOrder(['c', 'b', 'a'], rows)).toEqual([{ id: 'c' }, { id: 'a' }]);
    expect(inOrder([], rows)).toEqual([]);
  });
});
