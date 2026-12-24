import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { useTheme } from '@/theme/theme';
import { firstName, rivalOf } from '../logic';
import type { BoardProps } from './props';

const LIGHT = '#EFE7DA';
const DARK = '#9C7FD6';
const LAST = '#F2D479';
const ICONS = {
  k: 'chess-king',
  q: 'chess-queen',
  r: 'chess-rook',
  b: 'chess-bishop',
  n: 'chess-knight',
  p: 'chess-pawn',
} as const;
type Kind = keyof typeof ICONS;
const PROMOTIONS = ['q', 'r', 'b', 'n'] as const;

export function Chess({ game, view, seat, myTurn, width, play }: BoardProps<'CHESS'>) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  const [from, setFrom] = useState<number | null>(null);
  const [promoting, setPromoting] = useState<{ from: number; to: number } | null>(null);
  const size = Math.floor(Math.min(width, 420) / 8);
  const white = view.white === seat;
  const running = game.status === 'ACTIVE';
  const targets = view.legal.filter((s) => s.from === from);
  const kingInCheck = view.check ? (view.moves.length % 2 === 0 ? 'K' : 'k') : null;

  function tap(square: number) {
    const step = targets.find((s) => s.to === square);
    if (step?.promotes) return setPromoting({ from: step.from, to: step.to });
    if (step) {
      setFrom(null);
      return play({ game: 'CHESS', from: step.from, to: step.to });
    }
    setFrom(view.legal.some((s) => s.from === square) ? square : null);
  }

  return (
    <View style={styles.block}>
      <View style={[styles.board, { width: size * 8, height: size * 8 }]}>
        {Array.from({ length: 64 }, (_, i) => {
          const square = white ? i : 63 - i;
          const piece = view.board[square]!;
          const dark = ((square >> 3) + (square & 7)) % 2 === 1;
          const lit = square === view.last?.from || square === view.last?.to;
          const target = targets.some((s) => s.to === square);
          return (
            <Pressable
              key={square}
              accessibilityRole="button"
              accessibilityLabel={`${'abcdefgh'[square & 7]}${8 - (square >> 3)}${
                piece === '.' ? '' : ` ${t(`games.chess.piece.${piece.toLowerCase() as Kind}`)}`
              }`}
              disabled={!myTurn}
              onPress={() => tap(square)}
              style={[
                styles.square,
                {
                  width: size,
                  height: size,
                  backgroundColor:
                    piece === kingInCheck ? '#E57373' : lit ? LAST : dark ? DARK : LIGHT,
                },
                square === from ? styles.chosen : null,
              ]}
            >
              {piece === '.' ? null : <Piece piece={piece} size={size * 0.84} />}
              {target ? (
                <View style={piece === '.' ? styles.free : [styles.take, { borderRadius: size }]} />
              ) : null}
            </Pressable>
          );
        })}
      </View>

      {promoting ? (
        <View style={styles.row}>
          {PROMOTIONS.map((kind) => (
            <Pressable
              key={kind}
              accessibilityRole="button"
              accessibilityLabel={t(`games.chess.piece.${kind}`)}
              onPress={() => {
                setPromoting(null);
                setFrom(null);
                play({ game: 'CHESS', ...promoting, promotion: kind });
              }}
              style={[styles.promotion, { borderRadius: radius.sm, backgroundColor: DARK }]}
            >
              <Piece piece={white ? kind.toUpperCase() : kind} size={40} />
            </Pressable>
          ))}
        </View>
      ) : null}

      {running && view.drawOffer !== null && view.drawOffer !== seat ? (
        <View
          style={[styles.offer, { backgroundColor: colors.primarySoft, borderRadius: radius.md }]}
        >
          <AppText variant="bodyStrong" style={styles.flex}>
            {t('games.chess.drawOffered', {
              name: firstName(rivalOf(game)?.user.displayName ?? ''),
            })}
          </AppText>
          <Button
            compact
            label={t('games.chess.accept')}
            onPress={() => play({ game: 'CHESS', draw: 'accept' })}
          />
          <Button
            compact
            variant="secondary"
            label={t('games.chess.decline')}
            onPress={() => play({ game: 'CHESS', draw: 'decline' })}
          />
        </View>
      ) : null}
      {running && view.moves.length > 1 && view.drawOffer === null ? (
        <Button
          compact
          variant="plain"
          label={t('games.chess.offerDraw')}
          onPress={() => play({ game: 'CHESS', draw: 'offer' })}
        />
      ) : null}
      {running && view.drawOffer === seat ? (
        <AppText variant="caption" color="textSecondary" align="center">
          {t('games.chess.drawSent')}
        </AppText>
      ) : null}
    </View>
  );
}

/** White pieces get a dark edge, so that they stand out on light squares too. */
function Piece({ piece, size }: { piece: string; size: number }) {
  const icon = ICONS[piece.toLowerCase() as Kind];
  const white = piece === piece.toUpperCase();
  return (
    <View style={styles.piece}>
      <MaterialCommunityIcons name={icon} size={size} color="#241B38" />
      {white ? (
        <View style={styles.inner}>
          <MaterialCommunityIcons name={icon} size={size * 0.84} color="#FFFFFF" />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 12 },
  board: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    direction: 'ltr',
    alignSelf: 'center',
    borderRadius: 12,
    overflow: 'hidden',
  },
  square: { alignItems: 'center', justifyContent: 'center' },
  chosen: { borderWidth: 3, borderColor: '#241B38' },
  free: {
    position: 'absolute',
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: 'rgba(36, 27, 56, 0.45)',
  },
  take: { ...StyleSheet.absoluteFill, borderWidth: 4, borderColor: 'rgba(36, 27, 56, 0.45)' },
  piece: { alignItems: 'center', justifyContent: 'center' },
  inner: { position: 'absolute' },
  row: { flexDirection: 'row', justifyContent: 'center', gap: 10 },
  promotion: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center' },
  offer: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10 },
  flex: { flex: 1 },
});
