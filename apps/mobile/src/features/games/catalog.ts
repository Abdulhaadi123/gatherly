import type { GameType } from './queries';

/** The ground each game's picture (art.tsx) is drawn on. */
export const GAME_GROUND: Record<GameType, string> = {
  EIGHT_BALL_POOL: '#1F6F4A',
  CONNECT_FOUR: '#2F5FD0',
  SCRABBLE: '#9A6324',
  SEQUENCE: '#3B3A8C',
  LUDO: '#C2410C',
  HANGMAN: '#3F4A5A',
  DRAW_AND_GUESS: '#B83280',
  BULLSEYE: '#7FB2D9',
  DOTS_AND_BOXES: '#0F766E',
  KNOCKOUT: '#1E1730',
  CHESS: '#4A3426',
  TRIVIA_NIGHT: '#6B4FD8',
  HOT_TAKES: '#D9480F',
};

/** For two, in the order they are offered. The first to accept plays. */
export const DUELS: GameType[] = [
  'EIGHT_BALL_POOL',
  'CONNECT_FOUR',
  'SCRABBLE',
  'SEQUENCE',
  'LUDO',
  'HANGMAN',
  'DRAW_AND_GUESS',
  'BULLSEYE',
  'DOTS_AND_BOXES',
  'KNOCKOUT',
  'CHESS',
];
/** For a whole chat. */
export const GROUP_GAMES: GameType[] = ['TRIVIA_NIGHT', 'HOT_TAKES'];
export const isGroupGame = (type: GameType) => GROUP_GAMES.includes(type);

/** The two sides of a duel, the same on both phones. Both read well on the light and dark ground. */
export const SEAT_COLOURS = ['#6B4FD8', '#E8890C'] as const;
export const seatColour = (seat: number) => SEAT_COLOURS[seat % 2]!;
