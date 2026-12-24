import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { useAge } from '@/features/posts/parts';
import { mediaSource } from '@/lib/media';
import { sayError } from '@/lib/say';
import { useTheme } from '@/theme/theme';
import { openPlan } from './PlanCard';
import { PlanPicture } from './PlanPicture';
import { type Plan, useJoinPlan } from './queries';
import { usePlanDay } from './use-plan-day';

/** A plan among the posts of the home feed, with a way to join it right there. */
export function PlanFeedCard({ plan }: { plan: Plan }) {
  const { colors, radius, shadow } = useTheme();
  const { t } = useTranslation();
  const age = useAge(true);
  const join = useJoinPlan();
  const day = usePlanDay('weekday')(plan.day);

  return (
    <View
      style={[
        styles.card,
        shadow.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderRadius: radius.lg,
          // Warm at the top, so a plan stands out between the posts.
          experimental_backgroundImage: `linear-gradient(to bottom, ${colors.warningSoft}, ${colors.surface} 64px)`,
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={plan.author.displayName}
        onPress={() => router.push({ pathname: '/users/[id]', params: { id: plan.author.id } })}
        style={styles.author}
      >
        <Avatar uri={plan.author.photoUrl} name={plan.author.displayName} />
        <View style={styles.flex}>
          <AppText variant="bodyStrong" numberOfLines={1}>
            {plan.author.displayName}
          </AppText>
          <AppText color="textSecondary" numberOfLines={1}>
            <AppText variant="bodyStrong" color="primary">
              {t('plans.shared')}
            </AppText>
            {` · ${age(plan.createdAt)}`}
          </AppText>
        </View>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={plan.title}
        onPress={() => openPlan(plan.id)}
        style={styles.what}
      >
        <View
          style={[styles.picture, { backgroundColor: colors.primarySoft, borderRadius: radius.lg }]}
        >
          {plan.coverUrl ? (
            <Image
              source={mediaSource(plan.coverUrl)}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              recyclingKey={plan.id}
            />
          ) : (
            <PlanPicture plan={plan} size={88} />
          )}
        </View>
        <AppText variant="heading" numberOfLines={3}>
          {plan.title}
        </AppText>
        <View>
          <View style={styles.line}>
            <Ionicons name="calendar-outline" size={16} color={colors.warning} />
            <AppText numberOfLines={1} style={styles.flex}>
              {plan.area ? `${day} · ${plan.area}` : day}
            </AppText>
          </View>
          {plan.friendsCount > 0 ? (
            <AppText variant="caption" color="textSecondary">
              {t('plans.bringing', { count: plan.friendsCount })}
            </AppText>
          ) : null}
        </View>
      </Pressable>

      <View style={[styles.foot, { borderTopColor: colors.border }]}>
        <AppText variant="caption" color="textSecondary" style={styles.flex}>
          {plan.interestedCount > 0
            ? t('plans.responses', { count: plan.interestedCount })
            : t('plans.firstToRespond')}
        </AppText>
        {plan.myStatus === 'none' && plan.isOpen ? (
          <Button
            compact
            label={t('plans.joinPlan')}
            loading={join.isPending}
            onPress={() => join.mutate(plan.id, { onError: sayError })}
          />
        ) : (
          <Button
            compact
            variant="tonal"
            label={t(plan.myStatus === 'none' ? 'plans.view' : `plans.my.${plan.myStatus}`)}
            onPress={() => openPlan(plan.id)}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, padding: 16, gap: 12 },
  flex: { flex: 1 },
  author: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  what: { gap: 10 },
  picture: {
    aspectRatio: 2.5,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  line: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  foot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
  },
});
