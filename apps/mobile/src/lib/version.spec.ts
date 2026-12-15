import { describe, expect, it } from 'vitest';
import { compareVersions, isVersionSupported } from './version';

describe('compareVersions', () => {
  it('compares numerically, not as text', () => {
    expect(compareVersions('1.10.0', '1.9.2')).toBe(1);
    expect(compareVersions('1.9.2', '1.10.0')).toBe(-1);
  });

  it('treats equal and shorter versions correctly', () => {
    expect(compareVersions('2.0.0', '2.0.0')).toBe(0);
    expect(compareVersions('2.0', '2.0.0')).toBe(0);
    expect(compareVersions('2', '2.0.1')).toBe(-1);
  });
});

describe('isVersionSupported', () => {
  it('allows the minimum itself and anything newer', () => {
    expect(isVersionSupported('1.2.0', '1.2.0')).toBe(true);
    expect(isVersionSupported('1.3.0', '1.2.0')).toBe(true);
  });

  it('blocks older builds', () => {
    expect(isVersionSupported('1.1.9', '1.2.0')).toBe(false);
  });

  it('never blocks when the server minimum is 0.0.0 (default)', () => {
    expect(isVersionSupported('0.0.1', '0.0.0')).toBe(true);
  });
});
