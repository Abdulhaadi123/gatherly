import Ionicons from '@expo/vector-icons/Ionicons';
import { I18nManager, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/theme/theme';
import type { ProgressNote } from './logic';
import type { PlanProgress as Progress } from './queries';

/** "1 of 3 plans this week": what is still missing for the badge, or that it is there. */
export function PlanProgress({ progress, note }: { progress: Progress; note: ProgressNote }) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  const { started, goal } = progress;
  return (
    <View
      accessible
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.lg },
      ]}
    >
      <View style={styles.marks}>
        {Array.from({ length: goal }, (_, index) => {
          const done = index < started;
          return (
            <View
              key={index}
              style={[
                styles.mark,
                {
                  borderColor: done ? colors.primary : colors.border,
                  backgroundColor: done ? colors.primary : 'transparent',
                },
              ]}
            >
              {done ? <Ionicons name="checkmark" size={16} color={colors.textOnPrimary} /> : null}
            </View>
          );
        })}
      </View>
      <View style={styles.flex}>
        <AppText variant="bodyStrong">{t('plans.progress.title', { started, goal })}</AppText>
        <AppText variant="caption" color="textSecondary">
          {t(`plans.progress.${note}`, { goal })}
        </AppText>
      </View>
    </View>
  );
}

/** How the deck works, for whoever has not used it lately. */
export function DeckHint() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  // The row and the gesture are mirrored in a right-to-left language; an icon is not.
  const [away, open] = I18nManager.isRTL
    ? (['arrow-forward', 'arrow-back'] as const)
    : (['arrow-back', 'arrow-forward'] as const);
  return (
    // Screen readers get the same as actions on the card itself.
    <View style={styles.hint} aria-hidden importantForAccessibility="no-hide-descendants">
      <Ionicons name={away} size={16} color={colors.textSecondary} />
      <AppText variant="small">{t('plans.deck.skip')}</AppText>
      <AppText variant="small" style={styles.middle}>
        {t('plans.deck.details')}
      </AppText>
      <AppText variant="small">{t('plans.deck.open')}</AppText>
      <Ionicons name={open} size={16} color={colors.success} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, borderWidth: 1, padding: 14 },
  marks: { flexDirection: 'row', gap: 6 },
  mark: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hint: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  middle: { marginHorizontal: 12 },
});
