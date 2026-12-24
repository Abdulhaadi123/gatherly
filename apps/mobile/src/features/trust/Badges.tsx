import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import type { PublicProfile } from '@/features/friends/queries';
import { useTheme } from '@/theme/theme';

type Badge = PublicProfile['badges'][number];

const ICONS = {
  verified_host: 'checkmark',
  top_rated_host: 'star',
  community_admin: 'shield-half',
} as const satisfies Record<Badge, string>;

/** "Verified host", "Top-rated host", "Admin · <circle>": what somebody has earned. */
export function Badges({
  badges,
  adminOf,
  ranking,
}: Pick<PublicProfile, 'badges' | 'adminOf' | 'ranking'>) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  if (badges.length === 0 && !ranking) return null;
  return (
    <View style={styles.row}>
      {ranking ? (
        <View
          style={[styles.badge, { backgroundColor: colors.premiumSoft, borderRadius: radius.md }]}
        >
          <Ionicons name="trophy" size={16} color={colors.accentStar} />
          <AppText variant="bodyStrong" style={styles.label}>
            {t('badges.ranking', { rank: ranking.rank, game: t(`games.names.${ranking.type}`) })}
          </AppText>
        </View>
      ) : null}
      {badges.map((badge) => (
        <View
          key={badge}
          style={[styles.badge, { backgroundColor: colors.primarySoft, borderRadius: radius.md }]}
        >
          <Ionicons
            name={ICONS[badge]}
            size={16}
            color={badge === 'top_rated_host' ? colors.accentStar : colors.text}
          />
          <AppText variant="bodyStrong" style={styles.label}>
            {t(`badges.${badge}`, { circle: adminOf ?? '' })}
          </AppText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  // A long circle name wraps inside its badge instead of running off the screen.
  label: { flexShrink: 1 },
  badge: {
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
});
