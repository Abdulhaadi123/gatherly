import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { storePrice } from '@/features/meet/logic';
import { ActivePlan, CloseScreen, PlanFooter, PlanHero, storeName } from '@/features/meet/PlanPage';
import { useMeetStatus } from '@/features/meet/queries';
import { PREMIUM, PRICES, STORE_READY } from '@/features/meet/store';
import { useTheme } from '@/theme/theme';

export default function MeetPremiumScreen() {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  const plus = useMeetStatus().data?.plus;

  const perks = [
    ['checkmark', t('meet.premium.swipes')],
    ['game-controller', t('meet.premium.games')],
    ['airplane', t('meet.premium.travel')],
    ['chatbubble', t('meet.premium.messages', { count: PREMIUM.messagesAMonth })],
    ['flash', t('meet.premium.boost', { hours: PREMIUM.boostHours })],
  ] as const;

  return (
    <CloseScreen>
      <PlanHero premium name={t('meet.premium.name')} subtitle={t('meet.premium.subtitle')} />

      <View
        style={[
          styles.perks,
          {
            borderColor: colors.premiumFill,
            backgroundColor: colors.premiumSoft,
            borderRadius: radius.lg,
          },
        ]}
      >
        <AppText variant="bodyStrong" color="premium">
          {t('meet.premium.everything')}
        </AppText>
        {perks.map(([icon, text]) => (
          <View key={icon} style={styles.perk}>
            <Ionicons name={icon} size={20} color={colors.premium} />
            <AppText style={styles.flex}>{text}</AppText>
          </View>
        ))}
      </View>

      {plus?.plan === 'premium' ? (
        <ActivePlan plus={plus} />
      ) : (
        <>
          <AppText variant="caption" color="textSecondary" align="center">
            {t('meet.plus.renewsMonthly', { store: storeName })}
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: !STORE_READY }}
            disabled={!STORE_READY}
            // Buying is wired up when the store accounts exist (see store.ts).
            onPress={() => undefined}
            style={[
              styles.buy,
              {
                backgroundColor: colors.premiumFill,
                borderRadius: radius.pill,
                opacity: STORE_READY ? 1 : 0.6,
              },
            ]}
          >
            <AppText variant="button">
              {t('meet.plus.continue', {
                plan: t('meet.premium.name'),
                price: storePrice(PRICES.premium),
              })}
            </AppText>
          </Pressable>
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
  perks: { borderWidth: 1, padding: 16, gap: 16 },
  perk: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  buy: { minHeight: 54, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
});
