import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { monthlyValue, storePrice } from '@/features/meet/logic';
import { ActivePlan, CloseScreen, PlanFooter, PlanHero, storeName } from '@/features/meet/PlanPage';
import { useMeetStatus } from '@/features/meet/queries';
import { LIKES_PER_DAY, PRICES, STORE_READY } from '@/features/meet/store';
import { useTheme } from '@/theme/theme';

type Period = 'monthly' | 'weekly';

export default function MeetPlusScreen() {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  const plus = useMeetStatus().data?.plus;
  const [period, setPeriod] = useState<Period>('monthly');
  const value = monthlyValue(PRICES.monthly, PRICES.weekly);
  const plan = t(`meet.plus.${period}`);

  const perks = [
    ['heart-outline', t('meet.plus.likes', { count: LIKES_PER_DAY.plus }), null],
    ['eye-outline', t('meet.plus.viewers'), null],
    ['people-outline', t('meet.plus.liked'), t('meet.plus.monthly')],
  ] as const;

  return (
    <CloseScreen>
      <PlanHero name={t('meet.plusButton')} subtitle={t('meet.plus.subtitle')} />

      <View style={[styles.perks, { borderColor: colors.border, borderRadius: radius.lg }]}>
        {perks.map(([icon, text, tag], index) => (
          <View
            key={icon}
            style={[styles.perk, index > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}
          >
            <Ionicons name={icon} size={20} color={colors.primary} />
            <AppText style={styles.flex}>{text}</AppText>
            {tag ? (
              <AppText variant="caption" color="textSecondary">
                {tag}
              </AppText>
            ) : null}
          </View>
        ))}
      </View>

      {plus ? (
        <ActivePlan plus={plus} />
      ) : (
        <>
          <View style={styles.choices}>
            {(['monthly', 'weekly'] as const).map((choice) => {
              const selected = choice === period;
              return (
                <Pressable
                  key={choice}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  onPress={() => setPeriod(choice)}
                  style={[
                    styles.choice,
                    {
                      borderColor: selected ? colors.primary : colors.border,
                      borderRadius: radius.lg,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.ribbon,
                      { backgroundColor: choice === 'monthly' ? colors.primary : 'transparent' },
                    ]}
                  >
                    {choice === 'monthly' ? (
                      <AppText variant="caption" color="textOnPrimary">
                        {t('meet.plus.save', { percent: value.savedPercent })}
                      </AppText>
                    ) : null}
                  </View>
                  <View style={styles.choiceBody}>
                    <View style={styles.choiceTop}>
                      <AppText variant="bodyStrong" style={styles.flex}>
                        {t(`meet.plus.${choice}`)}
                      </AppText>
                      <Ionicons
                        name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                        size={24}
                        color={selected ? colors.primary : colors.textSecondary}
                      />
                    </View>
                    <AppText variant="title">{storePrice(PRICES[choice])}</AppText>
                    {choice === 'monthly' ? (
                      <AppText variant="caption" color="textSecondary">
                        {t('meet.plus.aWeek', { price: storePrice(value.aWeek) })}
                      </AppText>
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
          <AppText variant="caption" color="textSecondary" align="center">
            {t(period === 'monthly' ? 'meet.plus.renewsMonthly' : 'meet.plus.renewsWeekly', {
              store: storeName,
            })}
          </AppText>
          <Button
            label={t('meet.plus.continue', { plan, price: storePrice(PRICES[period]) })}
            disabled={!STORE_READY}
            // Buying is wired up when the store accounts exist (see store.ts).
            onPress={() => undefined}
          />
          {STORE_READY ? null : (
            <AppText variant="caption" color="textSecondary" align="center">
              {t('meet.plus.soon')}
            </AppText>
          )}
        </>
      )}

      <PlanFooter />
    </CloseScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  perks: { borderWidth: 1, paddingHorizontal: 16 },
  perk: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56 },
  choices: { flexDirection: 'row', gap: 10 },
  choice: { flex: 1, borderWidth: 2, overflow: 'hidden' },
  ribbon: { height: 26, alignItems: 'center', justifyContent: 'center' },
  choiceBody: { padding: 14, paddingTop: 8, gap: 4 },
  choiceTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
