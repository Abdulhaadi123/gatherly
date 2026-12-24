import type { GameView } from '../queries';
import { Bullseye } from './Bullseye';
import { Chess } from './Chess';
import { ConnectFour } from './ConnectFour';
import { DotsAndBoxes } from './DotsAndBoxes';
import { DrawAndGuess } from './DrawAndGuess';
import { FiveInARow } from './FiveInARow';
import { Hangman } from './Hangman';
import { HotTakes } from './HotTakes';
import { Knockout } from './Knockout';
import { Ludo } from './Ludo';
import { Pool } from './Pool';
import type { BoardProps } from './props';
import { TriviaNight } from './TriviaNight';
import { WordTiles } from './WordTiles';

type AnyBoard = Omit<BoardProps<GameView['game']>, 'view'> & { view: GameView };

/** The board of whichever game this is. */
export function Board({ view, ...rest }: AnyBoard) {
  // What a player has picked up belongs to one position: a new one starts with empty hands.
  const fresh = `${rest.game.version}`;
  switch (view.game) {
    case 'BULLSEYE':
      return <Bullseye view={view} {...rest} />;
    case 'CHESS':
      return <Chess key={fresh} view={view} {...rest} />;
    case 'CONNECT_FOUR':
      return <ConnectFour view={view} {...rest} />;
    case 'DOTS_AND_BOXES':
      return <DotsAndBoxes view={view} {...rest} />;
    case 'DRAW_AND_GUESS':
      return <DrawAndGuess view={view} {...rest} />;
    case 'EIGHT_BALL_POOL':
      return <Pool view={view} {...rest} />;
    case 'HANGMAN':
      return <Hangman view={view} {...rest} />;
    case 'HOT_TAKES':
      return <HotTakes view={view} {...rest} />;
    case 'KNOCKOUT':
      return <Knockout view={view} {...rest} />;
    case 'LUDO':
      return <Ludo view={view} {...rest} />;
    case 'SCRABBLE':
      return <WordTiles key={fresh} view={view} {...rest} />;
    case 'SEQUENCE':
      return <FiveInARow key={fresh} view={view} {...rest} />;
    case 'TRIVIA_NIGHT':
      return <TriviaNight view={view} {...rest} />;
  }
}
