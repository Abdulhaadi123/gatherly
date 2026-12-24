import type { ColorScheme } from './tokens';

export interface Bubble {
  fill: string;
  /** What is written on it. */
  ink: string;
}

const onColour = (fill: string): Bubble => ({ fill, ink: '#FFFFFF' });

/** Colours for the messages somebody writes. White reads well on all but the last. */
const BUBBLES = {
  iris: onColour('#4A69DE'),
  ember: onColour('#D63644'),
  tide: onColour('#1A6FD0'),
  moss: onColour('#1D7F50'),
  bloom: onColour('#CC3A6E'),
  dusk: onColour('#3F58E8'),
  ink: onColour('#141416'),
  lemon: { fill: '#FFC93C', ink: '#16141C' },
} satisfies Record<string, Bubble>;

/** Black would be lost on a dark page. */
const PAPER: Bubble = { fill: '#E9E7EF', ink: '#16141C' };

export type ChatTheme = 'classic' | keyof typeof BUBBLES;
export const CHAT_THEMES = ['classic', ...Object.keys(BUBBLES)] as ChatTheme[];

export const isChatTheme = (value: unknown): value is ChatTheme =>
  (CHAT_THEMES as unknown[]).includes(value);

/** `classic`: the usual colours of the app. */
export function bubbleOf(theme: ChatTheme, scheme: ColorScheme, classic: Bubble): Bubble {
  if (theme === 'classic') return classic;
  return theme === 'ink' && scheme === 'dark' ? PAPER : BUBBLES[theme];
}
