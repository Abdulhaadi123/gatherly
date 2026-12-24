import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import type { PublicProfile } from '@/features/friends/queries';
import { useTheme } from '@/theme/theme';

type Badge = PublicProfile['badges'][number];

const ICONS = {
  moderator: 'shield-checkmark',
  community_admin: 'shield-half',
  ranking: 'trophy',
  verified_host: 'checkmark',
  top_rated_host: 'star',
  founding_member: 'sparkles',
  social_starter: 'chatbubbles',
} as const satisfies Record<Badge, string>;

/** These stand out from the rest. */
const GOLDEN: readonly Badge[] = ['ranking', 'top_rated_host', 'founding_member'];

/** "Moderator", "Admin · <circle>", "Top-rated host": what somebody does here or has earned. */
export function Badges({
  badges,
  adminOf,
  ranking,
}: Pick<PublicProfile, 'badges' | 'adminOf' | 'ranking'>) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  if (badges.length === 0) return null;
  const values = {
    circle: adminOf ?? '',
    rank: ranking?.rank ?? '',
    game: ranking ? t(`games.names.${ranking.type}`) : '',
  };
  return (
    <View style={styles.row}>
      {badges.map((badge) => (
        <View
          key={badge}
          style={[
            styles.badge,
            {
              backgroundColor: badge === 'moderator' ? colors.premiumSoft : colors.primarySoft,
              borderRadius: radius.md,
            },
          ]}
        >
          <Ionicons
            name={ICONS[badge]}
            size={16}
            color={GOLDEN.includes(badge) ? colors.accentStar : colors.text}
          />
          <AppText variant="bodyStrong" style={styles.label}>
            {t(`badges.${badge}`, values)}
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
