import { resolveRequestId } from './logger.js';

describe('resolveRequestId', () => {
  it('keeps a sane incoming id', () => {
    expect(resolveRequestId('abc12345-def')).toBe('abc12345-def');
  });

  it('uses the first value when the header repeats', () => {
    expect(resolveRequestId(['req-id-0001', 'other'])).toBe('req-id-0001');
  });

  it.each([
    undefined,
    '',
    'short',
    'has spaces in it!!',
    'x'.repeat(65),
    '<script>alert(1)</script>',
  ])('replaces an unusable id (%s)', (bad) => {
    const id = resolveRequestId(bad as string | undefined);
    expect(id).not.toBe(bad);
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
  });
});
