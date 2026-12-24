import { describe, expect, it } from 'vitest';
import { uuidAt } from './uuid-time.js';

describe('uuidAt', () => {
  it('sorts by time and starts with the milliseconds, like a UUID v7', () => {
    const at = new Date('2026-12-23T00:00:00.000Z');
    const id = uuidAt(at);
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7000-8000-0{12}$/);
    expect(parseInt(id.slice(0, 13).replace('-', ''), 16)).toBe(at.getTime());
    expect(uuidAt(new Date(at.getTime() - 1)) < id).toBe(true);
  });
});
