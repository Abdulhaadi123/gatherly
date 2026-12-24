import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppModal } from '@/components/ui/AppModal';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { errorKey } from '@/features/auth/errors';
import { useTheme } from '@/theme/theme';
import { useRateMember } from './queries';

const SCORES = [1, 2, 3, 4, 5] as const;

interface RateSheetProps {
  userId: string;
  /** What I gave before, shown already chosen. */
  mine: number | null;
  onClose: () => void;
}

/** "Your trust score": the rules, the score I am picking, five stars and Save. */
export function RateSheet({ userId, mine, onClose }: RateSheetProps) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const rate = useRateMember(userId);
  const [score, setScore] = useState(mine ?? 0);

  return (
    <AppModal visible animationType="slide" transparent onRequestClose={onClose}>
      <Pressable
        style={[styles.backdrop, { backgroundColor: colors.overlay }]}
        onPress={onClose}
        accessibilityLabel={t('common.close')}
      />
      <View
        style={[
          styles.sheet,
          {
            backgroundColor: colors.surface,
            // Over the shade, so that it also shows around the round corners.
            marginTop: -radius.xl,
            borderTopLeftRadius: radius.xl,
            borderTopRightRadius: radius.xl,
          },
        ]}
      >
        <View style={[styles.grip, { backgroundColor: colors.border }]} />
        <ScrollView contentContainerStyle={styles.body}>
          <AppText variant="title" accessibilityRole="header">
            {t('trust.sheetTitle')}
          </AppText>
          <AppText color="textSecondary">{t('trust.sheetBody')}</AppText>

          <View
            accessibilityLiveRegion="polite"
            style={[
              styles.chosen,
              {
                backgroundColor: colors.warningSoft,
                borderColor: colors.warning,
                borderRadius: radius.lg,
              },
            ]}
          >
            <View style={styles.row}>
              <View style={[styles.circle, { borderColor: colors.warning }]}>
                <AppText variant="title">{score ? score.toFixed(1) : '–'}</AppText>
              </View>
              <View style={styles.flex}>
                <AppText variant="heading">
                  {score ? t(`trust.levels.${score}`) : t('trust.choose')}
                </AppText>
                <AppText variant="caption" color="textSecondary">
                  {t(score ? 'trust.counts' : 'trust.chooseHint')}
                </AppText>
              </View>
            </View>
            <View style={[styles.track, { backgroundColor: colors.border }]}>
              <View
                style={[styles.fill, { width: `${score * 20}%`, backgroundColor: colors.warning }]}
              />
            </View>
          </View>

          <View style={styles.stars}>
            {SCORES.map((value) => {
              const on = value <= score;
              return (
                <Pressable
                  key={value}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: value === score }}
                  accessibilityLabel={t('trust.stars', { count: value })}
                  onPress={() => setScore(value)}
                  style={[
                    styles.star,
                    {
                      borderRadius: radius.md,
                      borderColor: on ? colors.warning : colors.border,
                      backgroundColor: on ? colors.warningSoft : colors.surface,
                    },
                  ]}
                >
                  <Ionicons
                    name={on ? 'star' : 'star-outline'}
                    size={28}
                    color={on ? colors.warning : colors.textSecondary}
                  />
                  <AppText variant="caption">{value}</AppText>
                </Pressable>
              );
            })}
          </View>
          {rate.isError ? <Notice tone="error" message={t(errorKey(rate.error))} /> : null}
        </ScrollView>

        <View
          style={[
            styles.actions,
            { borderTopColor: colors.border, paddingBottom: insets.bottom + 12 },
          ]}
        >
          <View style={styles.flex}>
            <Button variant="secondary" label={t('common.cancel')} onPress={onClose} />
          </View>
          <View style={styles.flex}>
            <Button
              label={t('trust.save')}
              disabled={score === 0}
              loading={rate.isPending}
              onPress={() => rate.mutate(score, { onSuccess: onClose })}
            />
          </View>
        </View>
      </View>
    </AppModal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1 },
  flex: { flex: 1 },
  sheet: { maxHeight: '85%', paddingTop: 10 },
  grip: { alignSelf: 'center', width: 58, height: 6, borderRadius: 3 },
  body: { paddingHorizontal: 20, paddingVertical: 14, gap: 14 },
  chosen: { borderWidth: 1, padding: 18, gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  circle: {
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: '100%' },
  stars: { flexDirection: 'row', gap: 8 },
  star: { flex: 1, alignItems: 'center', paddingVertical: 12, gap: 4, borderWidth: 1 },
  actions: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
