import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/theme/theme';
import { seatColour } from '../catalog';
import { LUDO_RING, ludoCell } from '../logic';
import type { BoardProps } from './props';

const SIDE = 15;
const HOME = 56;
/** Nobody is captured here. */
const SAFE = [0, 8, 13, 21, 26, 34, 39, 47];
const PIPS: Record<number, [number, number][]> = {
  1: [[1, 1]],
  2: [[0, 0], [2, 2]],
  3: [[0, 0], [1, 1], [2, 2]],
  4: [[0, 0], [0, 2], [2, 0], [2, 2]],
  5: [[0, 0], [0, 2], [1, 1], [2, 0], [2, 2]],
  6: [[0, 0], [1, 0], [2, 0], [0, 2], [1, 2], [2, 2]],
}; // prettier-ignore

export function Ludo({ view, seat, myTurn, width, play }: BoardProps<'LUDO'>) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const size = Math.min(width, 420);
  const cell = size / SIDE;
  // My own corner is always the near one: for the second player the board is turned half round.
  const turned = seat === 1;
  const spot = ([row, column]: readonly number[]) =>
    turned ? [SIDE - 1 - row!, SIDE - 1 - column!] : [row!, column!];

  const ground = useMemo(() => {
    const square = (row: number, column: number, fill: string, key: string) => (
      <Rect
        key={key}
        x={column * cell}
        y={row * cell}
        width={cell}
        height={cell}
        fill={fill}
        stroke={colors.border}
        strokeWidth={1}
      />
    );
    return (
      <Svg width={size} height={size}>
        {[0, 1].map((s) => (
          <Rect
            key={`yard${s}`}
            x={s === 0 ? 0 : 9 * cell}
            y={s === 0 ? 9 * cell : 0}
            width={6 * cell}
            height={6 * cell}
            rx={cell}
            fill={seatColour(s)}
            opacity={0.28}
          />
        ))}
        {LUDO_RING.map(([row, column], i) =>
          square(
            row,
            column,
            i === 0
              ? seatColour(0)
              : i === 26
                ? seatColour(1)
                : SAFE.includes(i)
                  ? colors.primarySoft
                  : colors.surface,
            `r${i}`,
          ),
        )}
        {[0, 1].flatMap((s) =>
          Array.from({ length: 5 }, (_, i) => {
            const [row, column] = ludoCell(s, 51 + i, 0);
            return square(row, column, seatColour(s), `h${s}${i}`);
          }),
        )}
        <Path
          d={`M${6 * cell} ${9 * cell}H${9 * cell}L${7.5 * cell} ${7.5 * cell}Z`}
          fill={seatColour(0)}
        />
        <Path
          d={`M${6 * cell} ${6 * cell}H${9 * cell}L${7.5 * cell} ${7.5 * cell}Z`}
          fill={seatColour(1)}
        />
      </Svg>
    );
  }, [cell, colors, size]);

  const shown = view.die ?? view.last?.die ?? null;
  const rolling = myTurn && view.die === null;
  return (
    <View style={styles.block}>
      <View
        style={[styles.board, { width: size, height: size, backgroundColor: colors.surfaceMuted }]}
      >
        <View style={turned ? styles.turned : null}>{ground}</View>
        {view.tokens.flatMap((tokens, owner) =>
          tokens.map((steps, token) => {
            const [row, column] = spot(ludoCell(owner, steps, token));
            // Tokens sharing a square stand a little apart.
            const same = tokens.filter((s, i) => i < token && s === steps && steps >= 0).length;
            const mine = owner === seat && myTurn && view.movable.includes(token);
            const body = cell * 0.82;
            return (
              <Pressable
                key={`${owner}${token}`}
                accessibilityRole="button"
                accessibilityLabel={t('games.ludo.token', { n: token + 1 })}
                disabled={!mine}
                hitSlop={8}
                onPress={() => play({ game: 'LUDO', token })}
                style={[
                  styles.token,
                  {
                    left: column! * cell + (cell - body) / 2 + same * 4,
                    top: row! * cell + (cell - body) / 2 - same * 4,
                    width: body,
                    height: body,
                    borderRadius: body,
                    backgroundColor: seatColour(owner),
                    opacity: steps === HOME ? 0.85 : 1,
                    zIndex: mine ? 3 : 2,
                  },
                  mine ? styles.movable : null,
                ]}
              />
            );
          }),
        )}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          rolling ? t('games.ludo.roll') : t('games.ludo.rolled', { n: shown ?? 0 })
        }
        disabled={!rolling}
        onPress={() => play({ game: 'LUDO' })}
        style={({ pressed }) => [styles.roll, { opacity: pressed ? 0.6 : 1 }]}
      >
        <View
          style={[
            styles.die,
            { borderColor: rolling ? colors.primary : colors.border, backgroundColor: '#FFFFFF' },
          ]}
        >
          {(PIPS[shown ?? 0] ?? []).map(([r, c]) => (
            <View key={`${r}${c}`} style={[styles.pip, { top: 9 + r * 14, left: 9 + c * 14 }]} />
          ))}
        </View>
        <AppText variant="bodyStrong" color={rolling ? 'primary' : 'textSecondary'}>
          {rolling
            ? t('games.ludo.roll')
            : myTurn
              ? t('games.ludo.choose')
              : shown
                ? t('games.ludo.rolled', { n: shown })
                : ''}
        </AppText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 14, alignItems: 'center' },
  board: { direction: 'ltr', borderRadius: 16, overflow: 'hidden' },
  turned: { transform: [{ rotate: '180deg' }] },
  token: { position: 'absolute', borderWidth: 2, borderColor: '#FFFFFF', elevation: 2 },
  movable: { borderColor: '#16141C', borderWidth: 3 },
  roll: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60 },
  die: { width: 56, height: 56, borderRadius: 14, borderWidth: 2, direction: 'ltr' },
  pip: { position: 'absolute', width: 10, height: 10, borderRadius: 5, backgroundColor: '#16141C' },
});
