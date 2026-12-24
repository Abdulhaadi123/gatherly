import Ionicons from '@expo/vector-icons/Ionicons';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Notice } from '@/components/ui/Notice';
import { errorKey } from '@/features/auth/errors';
import { useTheme } from '@/theme/theme';
import { type GameType, useLeaderboard } from './queries';

const MEDALS = ['#E3A512', '#9AA3AF', '#B4713A'];

/** The best five of my country in one game. */
export function Leaderboard({ type }: { type: GameType }) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  const board = useLeaderboard(type);
  if (board.isPending) return <ActivityIndicator color={colors.primary} style={styles.wait} />;
  if (board.isError) return <Notice tone="error" message={t(errorKey(board.error))} />;
  const { items, unit } = board.data;
  if (items.length === 0)
    return (
      <View style={styles.empty}>
        <Ionicons name="trophy-outline" size={34} color={colors.textSecondary} />
        <AppText color="textSecondary" align="center">
          {t('games.leaderboard.empty')}
        </AppText>
      </View>
    );
  return items.map(({ rank, user, score }) => (
    <View
      key={user.id}
      style={[styles.row, { borderColor: colors.border, borderRadius: radius.md }]}
    >
      <View style={[styles.rank, { backgroundColor: MEDALS[rank - 1] ?? colors.surfaceMuted }]}>
        <AppText variant="bodyStrong" color={rank <= MEDALS.length ? 'textOnPrimary' : 'text'}>
          {rank}
        </AppText>
      </View>
      <Avatar uri={user.photoUrl} name={user.displayName} size={40} />
      <AppText variant="bodyStrong" numberOfLines={1} style={styles.name}>
        {user.displayName}
      </AppText>
      <AppText variant="bodyStrong" color="primary">
        {t(`games.leaderboard.${unit}`, { count: score })}
      </AppText>
    </View>
  ));
}

const styles = StyleSheet.create({
  wait: { padding: 32 },
  empty: { alignItems: 'center', gap: 10, padding: 28 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderWidth: 1 },
  rank: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  name: { flex: 1 },
});
