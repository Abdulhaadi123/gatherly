import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { NAV, canSee } from './nav';

describe('NAV', () => {
  it('lists every address once, and each has a page', () => {
    expect(new Set(NAV.map((item) => item.href)).size).toBe(NAV.length);
    for (const { href } of NAV)
      expect(
        existsSync(join(import.meta.dirname, '../app/(dashboard)', href, 'page.tsx')),
        href,
      ).toBe(true);
  });
});

describe('canSee', () => {
  it('shows a page only to the roles the API allows, and everything to SUPER_ADMIN', () => {
    expect(canSee('SUPPORT', ['ADMIN', 'SUPPORT'])).toBe(true);
    expect(canSee('MODERATOR', ['ADMIN', 'SUPPORT'])).toBe(false);
    expect(canSee('FINANCE', ['ADMIN'])).toBe(false);
    expect(canSee('SUPER_ADMIN', ['ADMIN'])).toBe(true);
  });
});
