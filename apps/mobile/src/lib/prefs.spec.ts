import { describe, expect, it, vi } from 'vitest';

// Only the pure parsing is under test; the storage and React bindings are mocked away.
vi.mock('expo-secure-store', () => ({}));
vi.mock('react', () => ({ useSyncExternalStore: vi.fn() }));
const { parsePrefs } = await import('./prefs');

describe('parsePrefs', () => {
  it('reads valid stored preferences', () => {
    expect(parsePrefs('{"language":"ar","darkMode":"dark"}')).toEqual({
      language: 'ar',
      darkMode: 'dark',
    });
  });

  it('falls back to defaults for nothing, garbage or unknown values', () => {
    const defaults = { language: null, darkMode: 'system' };
    expect(parsePrefs(null)).toEqual(defaults);
    expect(parsePrefs('not json')).toEqual(defaults);
    expect(parsePrefs('{"language":"fr","darkMode":"sepia"}')).toEqual(defaults);
  });
});
