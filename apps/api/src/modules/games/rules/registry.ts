import { z } from 'zod';
import type { GameType } from '../../../generated/prisma/client.js';
import { bullseye, bullseyeMove, bullseyeView } from './bullseye.js';
import { chess, chessMove, chessView } from './chess.js';
import { connectFour, connectFourMove, connectFourView } from './connect-four.js';
import { dotsAndBoxes, dotsMove, dotsView } from './dots-and-boxes.js';
import { drawAndGuess, drawMove, drawView } from './draw-and-guess.js';
import { hangman, hangmanMove, hangmanView } from './hangman.js';
import { hotTakes, hotTakesMove, hotTakesView } from './hot-takes.js';
import { knockout, knockoutMove, knockoutView } from './knockout.js';
import { ludo, ludoMove, ludoView } from './ludo.js';
import { pool, poolMove, poolView } from './pool.js';
import type { GameRules } from './rules.js';
import { sequence, sequenceMove, sequenceView } from './sequence.js';
import { triviaMove, triviaNight, triviaView } from './trivia-night.js';
import { wordTiles, wordTilesMove, wordTilesView } from './word-tiles.js';

/** Every move says which game it is for, so one endpoint can take them all and still be strict. */
export const moveSchema = z.discriminatedUnion('game', [
  bullseyeMove,
  chessMove,
  connectFourMove,
  dotsMove,
  drawMove,
  hangmanMove,
  hotTakesMove,
  knockoutMove,
  ludoMove,
  poolMove,
  sequenceMove,
  triviaMove,
  wordTilesMove,
]);
export type GameMove = z.infer<typeof moveSchema>;

export const viewSchema = z.discriminatedUnion('game', [
  bullseyeView,
  chessView,
  connectFourView,
  dotsView,
  drawView,
  hangmanView,
  hotTakesView,
  knockoutView,
  ludoView,
  poolView,
  sequenceView,
  triviaView,
  wordTilesView,
]);
export type GameView = z.infer<typeof viewSchema>;

/** Here the games only differ by name: what is inside a state is the business of its own rules. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyRules = GameRules<any, any, any, GameView>;

export const RULES: Record<GameType, AnyRules> = {
  BULLSEYE: bullseye,
  CHESS: chess,
  CONNECT_FOUR: connectFour,
  DOTS_AND_BOXES: dotsAndBoxes,
  DRAW_AND_GUESS: drawAndGuess,
  EIGHT_BALL_POOL: pool,
  HANGMAN: hangman,
  HOT_TAKES: hotTakes,
  KNOCKOUT: knockout,
  LUDO: ludo,
  SCRABBLE: wordTiles,
  SEQUENCE: sequence,
  TRIVIA_NIGHT: triviaNight,
};
