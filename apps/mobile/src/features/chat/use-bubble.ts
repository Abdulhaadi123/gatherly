import { usePrefs } from '@/lib/prefs';
import { type Bubble, bubbleOf, type ChatTheme } from '@/theme/bubbles';
import { useTheme } from '@/theme/theme';

/** What my messages look like, in one of the themes or in the one that is chosen. */
export function useBubble(theme?: ChatTheme): Bubble {
  const { colors, scheme } = useTheme();
  const { chatTheme } = usePrefs();
  return bubbleOf(theme ?? chatTheme, scheme, {
    fill: colors.primary,
    ink: colors.textOnPrimary,
  });
}
