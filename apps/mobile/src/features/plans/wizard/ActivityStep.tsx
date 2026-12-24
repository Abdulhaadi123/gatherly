import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { useTheme } from '@/theme/theme';
import { ACTIVITY_ICON, MAIN_ACTIVITIES, MORE_ACTIVITIES, type PlanDraft } from '../logic';

interface StepProps {
  draft: PlanDraft;
  patch: (changes: Partial<PlanDraft>) => void;
}

/** What to do: a tile per activity, or a switch to a skill exchange. */
export function ActivityStep({ draft, patch }: StepProps) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  // Comes back open when the activity chosen earlier is one of the extra ones.
  const [more, setMore] = useState(() =>
    (MORE_ACTIVITIES as readonly string[]).includes(draft.activity ?? ''),
  );

  return (
    <>
      <View style={styles.grid}>
        {(more ? [...MAIN_ACTIVITIES, ...MORE_ACTIVITIES] : MAIN_ACTIVITIES).map((key) => {
          const selected = draft.activity === key;
          const custom = key === 'custom';
          return (
            <Pressable
              key={key}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              onPress={() => patch({ activity: key })}
              style={[
                styles.tile,
                {
                  borderRadius: radius.lg,
                  borderColor: selected || custom ? colors.primary : colors.border,
                  borderStyle: custom && !selected ? 'dashed' : 'solid',
                  backgroundColor: selected ? colors.primarySoft : colors.surface,
                },
              ]}
            >
              <View style={styles.tileTop}>
                <View
                  style={[
                    styles.icon,
                    { backgroundColor: selected ? colors.surface : colors.primarySoft },
                  ]}
                >
                  <Ionicons name={ACTIVITY_ICON[key]} size={24} color={colors.primary} />
                </View>
                {custom ? (
                  <AppText variant="label" color="primary">
                    {t('plans.create.customBadge')}
                  </AppText>
                ) : null}
              </View>
              <AppText variant="bodyStrong">{t(`plans.activity.${key}`)}</AppText>
              <AppText variant="caption" color="textSecondary">
                {t(`plans.about.${key}`)}
              </AppText>
            </Pressable>
          );
        })}
      </View>
      {draft.activity === 'custom' ? (
        <TextField
          label={t('plans.create.customLabel')}
          value={draft.activityCustom}
          onChangeText={(activityCustom) => patch({ activityCustom })}
          maxLength={60}
        />
      ) : null}
      {!more ? (
        <Button
          variant="secondary"
          icon="chevron-down"
          label={t('plans.create.moreActivities')}
          onPress={() => setMore(true)}
        />
      ) : null}
      <Button
        variant="tonal"
        label={t('plans.create.makeSkillExchange')}
        onPress={() => patch({ kind: 'SKILL_EXCHANGE' })}
      />
    </>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { width: '48%', flexGrow: 1, borderWidth: 1.5, gap: 4, padding: 12 },
  tileTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
});
