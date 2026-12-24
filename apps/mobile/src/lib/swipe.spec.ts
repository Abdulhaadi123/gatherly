import { describe, expect, it } from 'vitest';
import { swipeDirection } from './swipe';

describe('letting go of a card', () => {
  it('counts a long drag, whatever its speed', () => {
    expect(swipeDirection(150, 0)).toBe(1);
    expect(swipeDirection(-150, 0)).toBe(-1);
    expect(swipeDirection(60, 0.2)).toBeNull();
    expect(swipeDirection(-119, 0)).toBeNull();
  });

  it('counts a quick flick, but not one that turned back', () => {
    expect(swipeDirection(50, 1.2)).toBe(1);
    expect(swipeDirection(-50, -1.2)).toBe(-1);
    expect(swipeDirection(50, -1.2)).toBeNull();
    expect(swipeDirection(10, 3)).toBeNull();
  });
});
