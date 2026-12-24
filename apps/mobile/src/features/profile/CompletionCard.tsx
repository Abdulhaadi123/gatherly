import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { I18nManager, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { ProgressRing } from '@/components/ui/ProgressRing';
import { useTheme } from '@/theme/theme';
import type { Me } from './queries';

/** How full my profile is and what to add next. Nothing once it is complete. */
export function CompletionCard({ completion }: { completion: Me['completion'] }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  if (completion.percent >= 100) return null;
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push('/profile/edit')}>
      <Card style={styles.card}>
        <ProgressRing percent={completion.percent} />
        <View style={styles.flex}>
          <AppText variant="heading">{t('profile.shine')}</AppText>
          {completion.nextStep ? (
            <AppText variant="caption" color="textSecondary">
              {t('profile.next', { step: t(`profile.steps.${completion.nextStep}`) })}
            </AppText>
          ) : null}
        </View>
        <Ionicons
          name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'}
          size={20}
          color={colors.textSecondary}
        />
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  flex: { flex: 1 },
});
