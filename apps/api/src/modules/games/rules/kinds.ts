import type { GameType } from '../../../generated/prisma/client.js';

/** Played by a whole chat, joined before the start; all others are a duel. */
export const GROUP_GAMES = ['TRIVIA_NIGHT', 'HOT_TAKES'] as const satisfies GameType[];

export const isGroupGame = (type: GameType): boolean =>
  (GROUP_GAMES as readonly GameType[]).includes(type);
