import { describe, expect, it } from 'vitest';
import { ADMIN_SECTIONS, findSection } from './nav';

describe('ADMIN_SECTIONS', () => {
  it('has unique slugs, so every route resolves to one section', () => {
    const slugs = ADMIN_SECTIONS.map((s) => s.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it('ties every section to a real phase and lists what it must cover', () => {
    for (const section of ADMIN_SECTIONS) {
      expect(section.phase).toBeGreaterThanOrEqual(1);
      expect(section.phase).toBeLessThanOrEqual(9);
      expect(section.features.length).toBeGreaterThan(0);
    }
  });

  it('finds a section by slug and returns undefined for unknown ones', () => {
    expect(findSection('payments')?.label).toBe('Payments');
    expect(findSection('nope')).toBeUndefined();
  });
});
