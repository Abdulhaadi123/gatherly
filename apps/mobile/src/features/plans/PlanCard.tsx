import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { type Href, router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Card } from '@/components/ui/Card';
import { cityName } from '@/lib/city';
import { useTheme } from '@/theme/theme';
import { mediaSource } from '@/lib/media';
import { ACTIVITY_ICON, parseDay } from './logic';
import type { Plan } from './queries';

export const openPlan = (id: string) => router.push(`/plans/${id}` as Href);

type Shown = Pick<Plan, 'kind' | 'activity' | 'activityCustom' | 'skill' | 'skillMode'>;

/** "Coffee & chats", "Kite flying" or "Teach · Photography": what a plan is about, in words. */
export function useWhat(): (plan: Shown) => string {
  const { t, i18n } = useTranslation();
  return (plan) => {
    if (plan.kind === 'SKILL_EXCHANGE') {
      const skill = plan.skill
        ? i18n.language.startsWith('ar') && plan.skill.nameAr
          ? plan.skill.nameAr
          : plan.skill.name
        : null;
      return [plan.skillMode ? t(`plans.mode.${plan.skillMode}`) : null, skill]
        .filter(Boolean)
        .join(' · ');
    }
    if (plan.activity === 'custom' && plan.activityCustom) return plan.activityCustom;
    return t(`plans.activity.${plan.activity ?? 'custom'}`);
  };
}

export function planIcon(plan: Pick<Plan, 'kind' | 'activity'>) {
  return plan.kind === 'SKILL_EXCHANGE' ? 'bulb-outline' : ACTIVITY_ICON[plan.activity ?? 'custom'];
}

/** One plan in a list: what and when on top, who made it below. */
export function PlanCard({ plan }: { plan: Plan }) {
  const { colors, radius } = useTheme();
  const { t, i18n } = useTranslation();
  const what = useWhat();
  const when = plan.day
    ? parseDay(plan.day).toLocaleDateString(i18n.language, {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
      })
    : t('plans.anyDay');
  const where = plan.area ?? cityName(plan.city);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={plan.title}
      onPress={() => openPlan(plan.id)}
    >
      <Card elevated style={styles.card}>
        <View style={styles.top}>
          {plan.coverUrl ? (
            <Image
              source={mediaSource(plan.coverUrl)}
              style={[
                styles.cover,
                { borderRadius: radius.md, backgroundColor: colors.surfaceMuted },
              ]}
              contentFit="cover"
              recyclingKey={plan.id}
            />
          ) : (
            <View
              style={[
                styles.cover,
                styles.icon,
                { borderRadius: radius.md, backgroundColor: colors.primarySoft },
              ]}
            >
              <Ionicons name={planIcon(plan)} size={30} color={colors.primary} />
            </View>
          )}
          <View style={styles.text}>
            <AppText variant="label" color="primary" numberOfLines={1}>
              {what(plan)}
            </AppText>
            <AppText variant="bodyStrong" numberOfLines={2}>
              {plan.title}
            </AppText>
            <AppText variant="caption" color="textSecondary" numberOfLines={1}>
              {when} · {where}
            </AppText>
          </View>
        </View>
        <View style={styles.bottom}>
          <Avatar uri={plan.author.photoUrl} name={plan.author.displayName} size={28} />
          <AppText variant="caption" color="textSecondary" numberOfLines={1} style={styles.flex}>
            {plan.author.displayName}
          </AppText>
          {plan.friendsOnly ? (
            <View style={styles.tag}>
              <Ionicons name="heart-outline" size={15} color={colors.textSecondary} />
              <AppText variant="caption" color="textSecondary">
                {t('plans.friendsOnly')}
              </AppText>
            </View>
          ) : null}
          <View style={styles.tag}>
            <Ionicons name="people-outline" size={16} color={colors.textSecondary} />
            <AppText variant="caption" color="textSecondary">
              {t('plans.joinedCount', { count: plan.joinedCount })}
            </AppText>
          </View>
        </View>
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12, padding: 14 },
  top: { flexDirection: 'row', gap: 12 },
  cover: { width: 76, height: 76 },
  icon: { alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 3, justifyContent: 'center' },
  bottom: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex: { flex: 1 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
