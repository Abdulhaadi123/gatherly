import type { ReactNode } from 'react';
import { Circle, G, Line, Path, Rect, Text } from 'react-native-svg';
import { SEAT_COLOURS } from './catalog';
import type { GameType } from './queries';

const [A, B] = SEAT_COLOURS;
const INK = '#17122B';
const PAPER = '#FFF9EF';

const letter = (x: number, y: number, size: number, text: string, fill = INK) => (
  <Text x={x} y={y} fontSize={size} fontWeight="bold" textAnchor="middle" fill={fill}>
    {text}
  </Text>
);
const tile = (x: number, y: number, text: string) => (
  <G key={text}>
    <Rect x={x} y={y} width={32} height={32} rx={6} fill="#F6DDA8" />
    {letter(x + 16, y + 24, 22, text)}
  </G>
);
const FOUR = [
  [null, null, null, B],
  [null, null, B, A],
  [null, B, A, A],
  [B, A, B, A],
];

/** Our own little pictures, drawn on a field of 100 by 100. */
export const ART: Record<GameType, ReactNode> = {
  EIGHT_BALL_POOL: (
    <>
      <Line x1={4} y1={96} x2={30} y2={70} stroke="#E9C48B" strokeWidth={6} />
      <Circle cx={56} cy={46} r={27} fill="#101014" />
      <Circle cx={56} cy={46} r={13} fill="#FFFFFF" />
      {letter(56, 53, 19, '8')}
      <Circle cx={82} cy={78} r={10} fill="#F2B705" />
      <Circle cx={18} cy={22} r={10} fill="#D92D20" />
    </>
  ),
  CONNECT_FOUR: FOUR.flatMap((row, y) =>
    row.map((disc, x) => (
      <Circle
        key={`${x}${y}`}
        cx={17 + x * 22}
        cy={17 + y * 22}
        r={8.5}
        fill={disc ?? '#1C3E8F'}
        stroke={disc ? '#FFFFFF' : 'none'}
        strokeWidth={1.5}
      />
    )),
  ),
  SCRABBLE: (
    <>
      {tile(16, 16, 'P')}
      {tile(52, 16, 'L')}
      {tile(16, 52, 'A')}
      {tile(52, 52, 'Y')}
    </>
  ),
  SEQUENCE: (
    <>
      {[0, 1, 2].flatMap((x) =>
        [0, 1, 2].map((y) => (
          <Rect
            key={`${x}${y}`}
            x={12 + x * 27}
            y={9 + y * 29}
            width={22}
            height={24}
            rx={4}
            fill={PAPER}
          />
        )),
      )}
      {[0, 1, 2].map((n) => (
        <Circle key={n} cx={23 + n * 27} cy={21 + n * 29} r={8.5} fill={B} />
      ))}
      {letter(23, 87, 20, '♥', '#D92D20')}
      {letter(77, 29, 20, '♠')}
    </>
  ),
  LUDO: (
    <>
      <Rect x={18} y={24} width={52} height={52} rx={12} fill="#FFFFFF" />
      {[
        [31, 37],
        [57, 37],
        [44, 50],
        [31, 63],
        [57, 63],
      ].map(([x, y]) => (
        <Circle key={`${x}${y}`} cx={x} cy={y} r={5} fill={INK} />
      ))}
      <Circle cx={80} cy={28} r={9} fill="#2F9E6B" stroke="#FFFFFF" strokeWidth={3} />
      <Circle cx={80} cy={74} r={9} fill="#F2B705" stroke="#FFFFFF" strokeWidth={3} />
    </>
  ),
  HANGMAN: (
    <>
      {letter(24, 58, 32, 'W', '#FFFFFF')}
      {letter(76, 58, 32, 'D', '#FFFFFF')}
      {[12, 38, 64].map((x) => (
        <Rect key={x} x={x} y={68} width={24} height={5} rx={2.5} fill={B} />
      ))}
      {letter(50, 58, 28, '?', '#8E9AAF')}
    </>
  ),
  DRAW_AND_GUESS: (
    <>
      <Path
        d="M12 74 C 24 30, 40 92, 52 56 S 70 40, 66 62"
        stroke="#FFFFFF"
        strokeWidth={6}
        strokeLinecap="round"
        fill="none"
      />
      <Path d="M66 62 L62 46 L80 18 L92 26 L74 54 Z" fill="#F2B705" />
      <Path d="M66 62 L62 46 L74 54 Z" fill={PAPER} />
    </>
  ),
  BULLSEYE: (
    <>
      <Circle cx={54} cy={44} r={34} fill="#FFFFFF" />
      <Circle cx={54} cy={44} r={24} fill="#2F5FD0" />
      <Circle cx={54} cy={44} r={15} fill="#FFFFFF" />
      <Circle cx={54} cy={44} r={7} fill="#D92D20" />
      <Circle cx={26} cy={78} r={12} fill={B} stroke="#FFFFFF" strokeWidth={3} />
    </>
  ),
  DOTS_AND_BOXES: (
    <>
      <Rect x={20} y={20} width={30} height={30} fill={B} />
      <Path
        d="M20 20 H50 V50 H20 Z M50 50 H80 M50 50 V80"
        stroke="#FFFFFF"
        strokeWidth={5}
        fill="none"
      />
      {[20, 50, 80].flatMap((x) =>
        [20, 50, 80].map((y) => <Circle key={`${x}${y}`} cx={x} cy={y} r={6} fill="#FFFFFF" />),
      )}
    </>
  ),
  KNOCKOUT: (
    <>
      <Circle cx={50} cy={54} r={38} fill="#5B4A8A" stroke="#B5A3FF" strokeWidth={4} />
      <Circle cx={36} cy={64} r={13} fill={A} stroke="#FFFFFF" strokeWidth={3} />
      <Circle cx={76} cy={26} r={13} fill={B} stroke="#FFFFFF" strokeWidth={3} />
      <Path
        d="M50 50 L62 40 M44 42 L50 30 M60 54 L70 50"
        stroke="#FFD84D"
        strokeWidth={5}
        strokeLinecap="round"
      />
    </>
  ),
  CHESS: (
    <>
      {[0, 1, 2, 3].flatMap((x) =>
        [0, 1, 2, 3].map((y) => (
          <Rect
            key={`${x}${y}`}
            x={x * 25}
            y={y * 25}
            width={25}
            height={25}
            fill={(x + y) % 2 ? '#8467C6' : '#EFE7DA'}
          />
        )),
      )}
      <Path
        d="M50 16 a12 12 0 0 1 8 21 c0 14 4 22 12 30 H30 c8 -8 12 -16 12 -30 a12 12 0 0 1 8 -21 Z M26 71 H74 V83 H26 Z"
        fill={INK}
      />
    </>
  ),
  TRIVIA_NIGHT: (
    <>
      <Path
        d="M14 20 H86 a6 6 0 0 1 6 6 V64 a6 6 0 0 1 -6 6 H48 L30 86 V70 H14 a6 6 0 0 1 -6 -6 V26 a6 6 0 0 1 6 -6 Z"
        fill="#FFFFFF"
      />
      {letter(50, 60, 42, '?', A)}
    </>
  ),
  HOT_TAKES: (
    <>
      <Path
        d="M52 10 c6 18 26 26 26 48 a28 28 0 0 1 -56 0 c0 -12 8 -18 12 -28 c4 6 8 8 10 14 c6 -8 10 -20 8 -34 Z"
        fill="#FFD84D"
      />
      <Path d="M50 52 c4 8 12 12 12 21 a12 12 0 0 1 -24 0 c0 -9 8 -12 12 -21 Z" fill="#D9480F" />
    </>
  ),
};
