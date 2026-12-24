import Svg from 'react-native-svg';
import { ART } from './art';
import { GAME_GROUND } from './catalog';
import type { GameType } from './queries';

/** The square picture of a game. */
export function GameIcon({ type, size = 52 }: { type: GameType; size?: number }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      style={{ borderRadius: size * 0.24, overflow: 'hidden', backgroundColor: GAME_GROUND[type] }}
    >
      {ART[type]}
    </Svg>
  );
}
