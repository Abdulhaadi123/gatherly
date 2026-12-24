import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { useTheme } from '@/theme/theme';
import type { Game } from '../queries';
import { useCountdown } from './props';

/** "Question 3 of 10" over a bar that runs out. */
export function RoundBar({
  round,
  rounds,
  msLeft,
  openMs,
  open,
  seenAt,
}: {
  round: number;
  rounds: number;
  msLeft: number | null;
  openMs: number;
  open: boolean;
  seenAt: number;
}) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const left = useCountdown(msLeft, seenAt, open);
  return (
    <View style={styles.block}>
      <View style={styles.row}>
        <AppText variant="caption" color="textSecondary" style={styles.flex}>
          {t('games.board.round', { n: round + 1, of: rounds })}
        </AppText>
        {open ? <AppText variant="bodyStrong">{Math.ceil(left / 1000)}</AppText> : null}
      </View>
      <View style={[styles.track, { backgroundColor: colors.border }]}>
        <View
          style={[
            styles.bar,
            {
              width: `${open ? Math.min(100, (left / openMs) * 100) : 0}%`,
              backgroundColor: left < 5000 ? colors.danger : colors.primary,
            },
          ]}
        />
      </View>
    </View>
  );
}

/** Who leads, best first; I am always in it. */
export function Standings({ game, scores, seat }: { game: Game; scores: number[]; seat: number }) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  const all = [...game.players].sort((a, b) => (scores[b.seat] ?? 0) - (scores[a.seat] ?? 0));
  const place = all.findIndex((p) => p.seat === seat);
  const top = all.slice(0, 5);
  if (place >= top.length) top.push(all[place]!);
  return (
    <View
      style={[
        styles.list,
        { backgroundColor: colors.surface, borderRadius: radius.md, borderColor: colors.border },
      ]}
    >
      {top.map((p) => (
        <View key={p.seat} style={styles.row}>
          <AppText variant="bodyStrong" color="textSecondary" style={styles.place}>
            {all.indexOf(p) + 1}
          </AppText>
          <Avatar uri={p.user.photoUrl} name={p.user.displayName} size={32} />
          <AppText
            variant={p.seat === seat ? 'bodyStrong' : 'body'}
            numberOfLines={1}
            style={styles.flex}
          >
            {p.seat === seat ? t('games.you') : p.user.displayName}
          </AppText>
          <AppText variant="bodyStrong" color="primary">
            {scores[p.seat] ?? 0}
          </AppText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 24 },
  flex: { flex: 1 },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  bar: { height: 8, borderRadius: 4 },
  list: { padding: 12, gap: 8, borderWidth: 1 },
  place: { width: 20 },
});
