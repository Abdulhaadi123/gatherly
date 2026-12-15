import { describe, expect, it } from 'vitest';
import { ADMIN_SECTIONS, LIVE_NAV, canSee, findSection } from './nav';

describe('ADMIN_SECTIONS', () => {
  it('has unique slugs, so every route resolves to one section', () => {
    const slugs = ADMIN_SECTIONS.map((s) => s.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it('ties every placeholder to a later phase and lists what it must cover', () => {
    for (const section of ADMIN_SECTIONS) {
      expect(section.phase).toBeGreaterThanOrEqual(2);
      expect(section.phase).toBeLessThanOrEqual(9);
      expect(section.features.length).toBeGreaterThan(0);
    }
  });

  it('finds a section by slug and returns undefined for unknown ones', () => {
    expect(findSection('payments')?.label).toBe('Payments');
    expect(findSection('nope')).toBeUndefined();
    expect(findSection('users')).toBeUndefined(); // a real page now, not a placeholder
  });

  it('never lets a placeholder claim the address of a live page', () => {
    const placeholders = new Set(ADMIN_SECTIONS.map((s) => `/${s.slug}`));
    for (const item of LIVE_NAV) expect(placeholders.has(item.href)).toBe(false);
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
