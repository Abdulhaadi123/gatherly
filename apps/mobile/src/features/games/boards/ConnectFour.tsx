import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { seatColour } from '../catalog';
import type { BoardProps } from './props';

const COLUMNS = 7;
const ROWS = 6;
const BOARD = '#2F5FD0';
const HOLE = '#1D3E8F';

export function ConnectFour({ view, myTurn, width, play }: BoardProps<'CONNECT_FOUR'>) {
  const { t } = useTranslation();
  const cell = Math.floor((Math.min(width, 420) - 12) / COLUMNS);
  return (
    <View style={[styles.board, { width: cell * COLUMNS + 12 }]}>
      {Array.from({ length: COLUMNS }, (_, column) => (
        <Pressable
          key={column}
          accessibilityRole="button"
          accessibilityLabel={t('games.board.column', { n: column + 1 })}
          disabled={!myTurn || view.cells[column] !== -1}
          onPress={() => play({ game: 'CONNECT_FOUR', column })}
          style={({ pressed }) => (pressed ? styles.pressed : null)}
        >
          {Array.from({ length: ROWS }, (_, row) => {
            const at = row * COLUMNS + column;
            const seat = view.cells[at]!;
            return (
              <View key={row} style={[styles.cell, { width: cell, height: cell }]}>
                <View style={[styles.hole, { borderRadius: cell }]}>
                  {seat === -1 ? null : (
                    <Disc
                      key={seat}
                      colour={seatColour(seat)}
                      drop={at === view.last ? (row + 1) * cell : 0}
                      won={view.line.includes(at)}
                    />
                  )}
                </View>
              </View>
            );
          })}
        </Pressable>
      ))}
    </View>
  );
}

function Disc({ colour, drop, won }: { colour: string; drop: number; won: boolean }) {
  const above = useSharedValue(drop);
  useEffect(() => {
    above.value = withTiming(0, { duration: 120 + drop });
  }, [above, drop]);
  const fall = useAnimatedStyle(() => ({ transform: [{ translateY: -above.value }] }));
  return (
    <Animated.View
      style={[styles.disc, { backgroundColor: colour }, won ? styles.won : null, fall]}
    />
  );
}

const styles = StyleSheet.create({
  board: {
    flexDirection: 'row',
    direction: 'ltr',
    alignSelf: 'center',
    padding: 6,
    borderRadius: 20,
    backgroundColor: BOARD,
    overflow: 'hidden',
  },
  pressed: { backgroundColor: 'rgba(255, 255, 255, 0.18)' },
  cell: { padding: 4 },
  hole: { flex: 1, backgroundColor: HOLE },
  disc: { flex: 1, borderRadius: 999, borderWidth: 3, borderColor: 'rgba(255, 255, 255, 0.35)' },
  won: { borderColor: '#FFFFFF', borderWidth: 4 },
});
