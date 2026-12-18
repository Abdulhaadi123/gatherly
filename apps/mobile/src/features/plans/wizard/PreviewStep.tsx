import { Image } from 'expo-image';
import { StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { useSkills } from '@/features/profile/queries';
import { useTheme } from '@/theme/theme';
import { type PlanDraft, parseDay } from '../logic';

/** The plan as others will read it, before it is posted. */
export function PreviewStep({ draft, circleId }: { draft: PlanDraft; circleId?: string }) {
  const { t, i18n } = useTranslation();
  const { radius } = useTheme();
  const skills = useSkills();
  const what =
    draft.kind === 'SKILL_EXCHANGE'
      ? [
          draft.skillMode ? t(`plans.mode.${draft.skillMode}`) : null,
          skills.data?.find((s) => s.id === draft.skillId)?.name,
        ]
          .filter(Boolean)
          .join(' · ')
      : draft.activity === 'custom'
        ? draft.activityCustom
        : draft.activity
          ? t(`plans.activity.${draft.activity}`)
          : '';

  return (
    <>
      <Card elevated style={styles.preview}>
        {draft.cover ? (
          <Image
            source={{ uri: draft.cover.uri }}
            style={[styles.cover, { borderRadius: radius.md }]}
            contentFit="cover"
          />
        ) : null}
        <AppText variant="label" color="primary">
          {what}
        </AppText>
        <AppText variant="title">{draft.title.trim()}</AppText>
        <AppText color="textSecondary">
          {draft.day
            ? parseDay(draft.day).toLocaleDateString(i18n.language, {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
              })
            : t('plans.anyDay')}
          {draft.area.trim() ? ` · ${draft.area.trim()}` : ''}
        </AppText>
        {draft.friendsCount > 0 ? (
          <AppText color="textSecondary">
            {t('plans.bringing', { count: draft.friendsCount })}
          </AppText>
        ) : null}
        {!circleId && draft.friendsOnly ? (
          <AppText color="textSecondary">{t('plans.create.friendsOnlyNote')}</AppText>
        ) : null}
        {draft.firstTimersWelcome ? (
          <AppText color="textSecondary">{t('plans.firstTimers')}</AppText>
        ) : null}
      </Card>
      <AppText variant="caption" color="textSecondary">
        {t('plans.create.lifetime')}
      </AppText>
    </>
  );
}

const styles = StyleSheet.create({
  cover: { width: '100%', aspectRatio: 4 / 3 },
  preview: { gap: 8 },
});
