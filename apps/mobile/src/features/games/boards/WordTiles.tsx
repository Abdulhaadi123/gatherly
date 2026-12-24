import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { useTheme } from '@/theme/theme';
import type { BoardProps } from './props';

const BLANK = '_';
const LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
const PREMIUM: Record<string, { ground: string; key: 'dl' | 'tl' | 'dw' | 'tw' }> = {
  d: { ground: '#CFE3FF', key: 'dl' },
  t: { ground: '#8FB8F5', key: 'tl' },
  D: { ground: '#FFD3DE', key: 'dw' },
  T: { ground: '#F79AAE', key: 'tw' },
};

interface Laid {
  cell: number;
  /** Which tile of the rack lies here. */
  tile: number;
  letter: string;
  blank: boolean;
}

export function WordTiles({ view, myTurn, width, play }: BoardProps<'SCRABBLE'>) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  const [laid, setLaid] = useState<Laid[]>([]);
  const [picked, setPicked] = useState<number | null>(null);
  /** Tiles marked for exchange; null when not exchanging. */
  const [swap, setSwap] = useState<number[] | null>(null);
  const [blankFor, setBlankFor] = useState<{ cell: number; tile: number } | null>(null);
  const cell = Math.floor(Math.min(width, 440) / view.size);
  const centre = (view.size * view.size - 1) / 2;

  function tapCell(at: number) {
    const mine = laid.find((l) => l.cell === at);
    if (mine) return setLaid(laid.filter((l) => l !== mine));
    if (picked === null || view.cells[at]) return;
    const { letter } = view.rack[picked]!;
    if (letter === BLANK) return setBlankFor({ cell: at, tile: picked });
    setLaid([...laid, { cell: at, tile: picked, letter, blank: false }]);
    setPicked(null);
  }

  function tapTile(tile: number) {
    if (swap)
      return setSwap(swap.includes(tile) ? swap.filter((x) => x !== tile) : [...swap, tile]);
    setPicked(picked === tile ? null : tile);
  }

  return (
    <View style={styles.block}>
      <View style={[styles.board, { width: cell * view.size }]}>
        {view.cells.map((tile, at) => {
          const mine = laid.find((l) => l.cell === at);
          const letter = tile?.letter ?? mine?.letter;
          const premium = PREMIUM[view.premium[at]!];
          return (
            <Pressable
              key={at}
              accessibilityRole="button"
              accessibilityLabel={
                letter ?? (premium ? t(`games.words.premium.${premium.key}`) : `${at + 1}`)
              }
              disabled={!!tile}
              onPress={() => tapCell(at)}
              style={[
                styles.cell,
                {
                  width: cell,
                  height: cell,
                  backgroundColor: letter ? '#F3D9A4' : (premium?.ground ?? '#F6F2EA'),
                },
                mine ? { borderColor: colors.primary, borderWidth: 2 } : null,
                view.last?.cells.includes(at) ? styles.fresh : null,
              ]}
            >
              {letter ? (
                <>
                  <AppText
                    style={[styles.letter, { fontSize: cell * 0.56 }]}
                    allowFontScaling={false}
                  >
                    {letter}
                  </AppText>
                  <AppText style={styles.value} allowFontScaling={false}>
                    {(tile ? tile.value : mine!.blank ? 0 : view.rack[mine!.tile]!.value) || ''}
                  </AppText>
                </>
              ) : premium || at === centre ? (
                <AppText style={styles.premium} allowFontScaling={false}>
                  {at === centre ? '★' : t(`games.words.short.${premium!.key}`)}
                </AppText>
              ) : null}
            </Pressable>
          );
        })}
      </View>

      {view.last ? (
        <AppText variant="caption" color="textSecondary" align="center">
          {view.last.kind === 'word'
            ? t('games.words.lastWord', {
                words: view.last.words.join(', '),
                points: view.last.points,
              })
            : t(`games.words.last.${view.last.kind}`)}
        </AppText>
      ) : null}

      <View style={styles.rack}>
        {view.rack.map(({ letter, value }, tile) => {
          const away = laid.some((l) => l.tile === tile);
          const chosen = picked === tile || swap?.includes(tile);
          return (
            <Pressable
              key={tile}
              accessibilityRole="button"
              accessibilityLabel={letter === BLANK ? t('games.words.blank') : letter}
              accessibilityState={{ selected: !!chosen, disabled: away }}
              disabled={away}
              onPress={() => tapTile(tile)}
              style={[
                styles.tile,
                {
                  borderRadius: radius.sm,
                  opacity: away ? 0.25 : 1,
                  borderColor: chosen ? colors.primary : '#D9B873',
                  transform: [{ translateY: chosen ? -6 : 0 }],
                },
              ]}
            >
              <AppText style={styles.tileLetter} allowFontScaling={false}>
                {letter === BLANK ? '' : letter}
              </AppText>
              <AppText style={styles.value} allowFontScaling={false}>
                {value || ''}
              </AppText>
            </Pressable>
          );
        })}
      </View>
      <AppText variant="caption" color="textSecondary" align="center">
        {t('games.words.left', { count: view.left })}
      </AppText>

      {!myTurn ? null : swap ? (
        <View style={styles.row}>
          <Button
            compact
            variant="secondary"
            label={t('common.cancel')}
            onPress={() => setSwap(null)}
          />
          <Button
            compact
            label={t('games.words.exchange', { count: swap.length })}
            disabled={swap.length === 0}
            onPress={() => play({ game: 'SCRABBLE', swap: swap.map((i) => view.rack[i]!.letter) })}
          />
        </View>
      ) : (
        <View style={styles.row}>
          {laid.length > 0 ? (
            <>
              <Button
                compact
                variant="secondary"
                label={t('games.words.clear')}
                onPress={() => setLaid([])}
              />
              <Button
                compact
                label={t('games.words.play')}
                onPress={() =>
                  play({
                    game: 'SCRABBLE',
                    place: laid.map(({ cell: at, letter, blank }) => ({ cell: at, letter, blank })),
                  })
                }
              />
            </>
          ) : (
            <>
              <Button
                compact
                variant="secondary"
                label={t('games.words.pass')}
                onPress={() => play({ game: 'SCRABBLE', pass: true })}
              />
              <Button
                compact
                variant="tonal"
                label={t('games.words.swap')}
                onPress={() => setSwap([])}
              />
            </>
          )}
        </View>
      )}

      <BottomSheet
        visible={blankFor !== null}
        title={t('games.words.chooseLetter')}
        onClose={() => setBlankFor(null)}
      >
        <View style={styles.letters}>
          {LETTERS.map((letter) => (
            <Pressable
              key={letter}
              accessibilityRole="button"
              accessibilityLabel={letter}
              onPress={() => {
                if (blankFor) setLaid([...laid, { ...blankFor, letter, blank: true }]);
                setBlankFor(null);
                setPicked(null);
              }}
              style={[styles.choice, { borderColor: colors.border, borderRadius: radius.sm }]}
            >
              <AppText variant="bodyStrong">{letter}</AppText>
            </Pressable>
          ))}
        </View>
      </BottomSheet>
    </View>
  );
}

const INK = '#3A2A10';
const styles = StyleSheet.create({
  block: { gap: 10 },
  board: { flexDirection: 'row', flexWrap: 'wrap', direction: 'ltr', alignSelf: 'center' },
  cell: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#D8CFBF',
  },
  fresh: { borderWidth: 2, borderColor: '#C98A1B' },
  letter: { color: INK, fontWeight: '700', lineHeight: undefined },
  value: { position: 'absolute', end: 2, bottom: 0, fontSize: 8, lineHeight: 10, color: INK },
  premium: { fontSize: 9, lineHeight: 12, color: '#4B4458' },
  rack: { flexDirection: 'row', direction: 'ltr', justifyContent: 'center', gap: 6, paddingTop: 6 },
  tile: {
    width: 44,
    height: 48,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F3D9A4',
  },
  tileLetter: { color: INK, fontWeight: '700', fontSize: 22, lineHeight: 28 },
  row: { flexDirection: 'row', justifyContent: 'center', gap: 10 },
  letters: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  choice: { width: 44, height: 44, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
