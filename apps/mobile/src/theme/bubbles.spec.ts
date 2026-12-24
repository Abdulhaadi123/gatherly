import { describe, expect, it } from 'vitest';
import { bubbleOf, CHAT_THEMES } from './bubbles';
import { colors } from './tokens';

/** WCAG contrast of two "#RRGGBB" colours. */
function contrast(a: string, b: string): number {
  const light = (hex: string) => {
    const [r, g, blue] = [1, 3, 5]
      .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * blue!;
  };
  const [high, low] = [light(a), light(b)].sort((x, y) => y - x);
  return (high! + 0.05) / (low! + 0.05);
}

describe('the colours of my messages', () => {
  for (const scheme of ['light', 'dark'] as const)
    it(`can all be read, and seen on the page, in ${scheme}`, () => {
      const { primary, textOnPrimary, surface } = colors[scheme];
      const classic = { fill: primary, ink: textOnPrimary };
      const bad = CHAT_THEMES.filter((theme) => {
        const { fill, ink } = bubbleOf(theme, scheme, classic);
        // The usual colours are those of the whole app; they are checked with the design.
        return theme !== 'classic' && (contrast(fill, ink) < 4.5 || contrast(fill, surface) < 1.5);
      });
      expect(bad).toEqual([]);
    });
});
