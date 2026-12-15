import { describe, expect, it } from 'vitest';
import { cursorArgs, cursorQuerySchema, toPage } from './pagination.js';

const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `id-${n - i}` }));

describe('toPage', () => {
  it('returns every row and no cursor when the page is not full', () => {
    expect(toPage(rows(3), 5)).toEqual({ items: rows(3), nextCursor: null });
  });

  it('drops the extra row and points the cursor at the last returned item', () => {
    const page = toPage(rows(6), 5);
    expect(page.items).toHaveLength(5);
    expect(page.nextCursor).toBe(page.items.at(-1)?.id);
  });

  it('maps rows to response shapes', () => {
    expect(toPage(rows(2), 5, (r) => r.id).items).toEqual(['id-2', 'id-1']);
  });

  it('has no cursor when the result is exactly one full page', () => {
    expect(toPage(rows(5), 5).nextCursor).toBeNull();
  });
});

describe('cursorArgs', () => {
  it('asks for one extra row, newest first', () => {
    expect(cursorArgs({ limit: 20 })).toEqual({ take: 21, orderBy: [{ id: 'desc' }] });
  });

  it('accepts an order that matches an index', () => {
    const args = cursorArgs({ limit: 5 }, [{ createdAt: 'desc' }, { id: 'desc' }]);
    expect(args.orderBy).toEqual([{ createdAt: 'desc' }, { id: 'desc' }]);
  });

  it('skips the cursor row itself', () => {
    const args = cursorArgs({ limit: 10, cursor: 'abc' });
    expect(args).toMatchObject({ take: 11, cursor: { id: 'abc' }, skip: 1 });
  });
});

describe('cursorQuerySchema', () => {
  it('defaults and bounds the limit, so no client can request a huge page', () => {
    expect(cursorQuerySchema.parse({}).limit).toBe(20);
    expect(cursorQuerySchema.parse({ limit: '50' }).limit).toBe(50);
    expect(() => cursorQuerySchema.parse({ limit: '500' })).toThrow();
    expect(() => cursorQuerySchema.parse({ limit: '0' })).toThrow();
  });

  it('rejects a cursor that is not a uuid', () => {
    expect(() => cursorQuerySchema.parse({ cursor: "1' OR 1=1" })).toThrow();
  });
});
