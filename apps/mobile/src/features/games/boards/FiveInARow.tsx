import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { useTheme } from '@/theme/theme';
import { seatColour } from '../catalog';
import type { BoardProps } from './props';

const SUITS: Record<string, string> = { S: '♠', H: '♥', D: '♦', C: '♣' };
const RED = '#C62828';
const INK = '#1D1B26';
const read = (card: string) => ({ rank: card.slice(0, -1), suit: card.slice(-1) });
const inkOf = (suit: string) => (suit === 'H' || suit === 'D' ? RED : INK);

export function FiveInARow({ view, myTurn, width, play }: BoardProps<'SEQUENCE'>) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [picked, setPicked] = useState<number | null>(null);
  const cell = Math.floor(Math.min(width, 440) / view.side);
  const held = picked === null ? null : (view.hand[picked] ?? null);
  const dead = held !== null && held.cells.length === 0;

  return (
    <View style={styles.block}>
      <View style={[styles.board, { width: cell * view.side }]}>
        {view.layout.map((card, at) => {
          const { rank, suit } = read(card);
          const free = card === 'free';
          const chip = view.chips[at]!;
          const open = myTurn && !!held?.cells.includes(at);
          const inRow = view.rows.some((r) => r.cells.includes(at));
          return (
            <Pressable
              key={at}
              accessibilityRole="button"
              accessibilityLabel={free ? t('games.sequence.free') : `${rank} ${SUITS[suit]}`}
              disabled={!open}
              onPress={() => held && play({ game: 'SEQUENCE', card: held.card, cell: at })}
              style={[
                styles.cell,
                { width: cell, height: cell * 1.12 },
                free ? { backgroundColor: colors.primarySoft } : null,
                open ? styles.open : null,
              ]}
            >
              {free ? (
                <AppText variant="small" color="primary">
                  ★
                </AppText>
              ) : (
                <AppText
                  style={[styles.card, { color: inkOf(suit), fontSize: cell * 0.36 }]}
                  allowFontScaling={false}
                >
                  {rank}
                  {'\n'}
                  {SUITS[suit]}
                </AppText>
              )}
              {chip === -1 ? null : (
                <View
                  style={[
                    styles.chip,
                    {
                      width: cell * 0.74,
                      height: cell * 0.74,
                      borderRadius: cell,
                      backgroundColor: seatColour(chip),
                      borderColor: inRow ? '#FFD54A' : '#FFFFFF',
                      borderWidth: inRow || at === view.last?.cell ? 3 : 1,
                    },
                  ]}
                />
              )}
            </Pressable>
          );
        })}
      </View>
      <View style={styles.hand}>
        {view.hand.map(({ card, cells }, i) => {
          const { rank, suit } = read(card);
          return (
            <Pressable
              key={i}
              accessibilityRole="button"
              accessibilityLabel={`${rank} ${SUITS[suit]}`}
              accessibilityState={{ selected: picked === i }}
              onPress={() => setPicked(picked === i ? null : i)}
              style={[
                styles.held,
                {
                  borderColor: picked === i ? colors.primary : colors.border,
                  transform: [{ translateY: picked === i ? -6 : 0 }],
                  opacity: cells.length === 0 ? 0.55 : 1,
                },
              ]}
            >
              <AppText style={[styles.heldText, { color: inkOf(suit) }]} allowFontScaling={false}>
                {rank}
                {'\n'}
                {SUITS[suit]}
              </AppText>
            </Pressable>
          );
        })}
      </View>
      {myTurn ? (
        <AppText variant="caption" color="textSecondary" align="center">
          {dead
            ? t('games.sequence.dead')
            : held?.card.startsWith('J')
              ? t(/[DC]$/.test(held.card) ? 'games.sequence.wild' : 'games.sequence.remove')
              : t('games.sequence.hint', { count: view.rowsToWin })}
        </AppText>
      ) : null}
      {dead && view.canSwap && myTurn ? (
        <Button
          compact
          variant="tonal"
          label={t('games.sequence.exchange')}
          onPress={() => held && play({ game: 'SEQUENCE', card: held.card })}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 12 },
  board: { flexDirection: 'row', flexWrap: 'wrap', direction: 'ltr', alignSelf: 'center' },
  cell: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#CFC9DA',
  },
  open: { backgroundColor: '#D8F5E3', borderWidth: 2, borderColor: '#2E9E6B' },
  card: { textAlign: 'center', lineHeight: 15 },
  chip: { position: 'absolute' },
  hand: { flexDirection: 'row', direction: 'ltr', justifyContent: 'center', gap: 5, paddingTop: 6 },
  held: {
    width: 44,
    height: 62,
    borderRadius: 8,
    borderWidth: 2,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heldText: { textAlign: 'center', fontSize: 18, lineHeight: 23 },
});
