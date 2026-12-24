import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { flattenPages } from '@/lib/paging';
import { mediaSource } from '@/lib/media';
import { useTheme } from '@/theme/theme';
import { openPlan } from './PlanCard';
import { PlanPicture } from './PlanPicture';
import { type Plan, usePlansOf } from './queries';
import { usePlanDay } from './use-plan-day';

/** On a profile: the plans this person made, side by side. Draws nothing when there are none. */
export function MadePlans({ userId }: { userId: string }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const plans = usePlansOf(userId);
  const items = flattenPages(plans.data);
  if (items.length === 0) return null;

  return (
    <View style={styles.block}>
      <View style={styles.head}>
        <Ionicons name="sparkles-outline" size={20} color={colors.primary} />
        <AppText variant="heading" accessibilityRole="header">
          {t('profile.plans')}
        </AppText>
      </View>
      <FlatList
        horizontal
        data={items}
        keyExtractor={(plan) => plan.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        onEndReached={() =>
          plans.hasNextPage && !plans.isFetchingNextPage && void plans.fetchNextPage()
        }
        renderItem={({ item }) => <MadePlan plan={item} />}
      />
    </View>
  );
}

function MadePlan({ plan }: { plan: Plan }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const day = usePlanDay('weekday')(plan.day);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${plan.title}. ${t('profile.hosted')}. ${day}`}
      onPress={() => openPlan(plan.id)}
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.lg },
      ]}
    >
      <View style={[styles.picture, { borderRadius: radius.md }]}>
        {plan.coverUrl ? (
          <Image
            source={mediaSource(plan.coverUrl)}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            recyclingKey={plan.id}
          />
        ) : (
          <PlanPicture plan={plan} size={64} />
        )}
        <View
          style={[styles.badge, { backgroundColor: colors.primary, borderRadius: radius.pill }]}
        >
          <Ionicons name="star" size={12} color={colors.textOnPrimary} />
          <AppText variant="small" color="textOnPrimary">
            {t('profile.hosted')}
          </AppText>
        </View>
      </View>
      <View style={styles.words}>
        <AppText variant="bodyStrong" numberOfLines={2}>
          {plan.title}
        </AppText>
        <AppText variant="caption" color="textSecondary">
          {day}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  block: { gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  row: { gap: 10 },
  card: { width: 206, borderWidth: 1, padding: 9, gap: 8 },
  picture: { height: 118, overflow: 'hidden' },
  badge: {
    position: 'absolute',
    top: 8,
    start: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  words: { gap: 2, paddingHorizontal: 4, paddingBottom: 4 },
});
