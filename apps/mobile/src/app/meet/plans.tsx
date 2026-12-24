import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { I18nManager, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { storePrice } from '@/features/meet/logic';
import { CloseScreen, PlanFooter } from '@/features/meet/PlanPage';
import { LIKES_PER_DAY, PREMIUM, PRICES } from '@/features/meet/store';
import { useTheme } from '@/theme/theme';

type Icon = keyof typeof Ionicons.glyphMap;

/** The two plans side by side; each opens its own page. */
export default function MeetPlansScreen() {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();

  const plans: {
    premium: boolean;
    icon: Icon;
    name: string;
    price: number;
    perks: [Icon, string][];
    open: () => void;
  }[] = [
    {
      premium: false,
      icon: 'heart',
      name: t('meet.plusButton'),
      price: PRICES.monthly,
      perks: [
        ['heart-outline', t('meet.plus.likes', { count: LIKES_PER_DAY.plus })],
        ['eye-outline', t('meet.plus.viewers')],
        ['people-outline', t('meet.plans.likedMonthly')],
      ],
      open: () => router.push('/meet/plus'),
    },
    {
      premium: true,
      icon: 'chatbubbles-outline',
      name: t('meet.premium.name'),
      price: PRICES.premium,
      perks: [
        ['add-circle-outline', t('meet.plans.allPlus')],
        ['chatbubble', t('meet.plans.messages', { count: PREMIUM.messagesAMonth })],
        ['flash', t('meet.plans.boost', { hours: PREMIUM.boostHours })],
        ['checkmark', t('meet.plans.unlimited')],
      ],
      open: () => router.push('/meet/premium'),
    },
  ];

  return (
    <CloseScreen>
      <AppText variant="display" align="center" accessibilityRole="header">
        {t('meet.plans.title')}
      </AppText>
      <AppText color="textSecondary" align="center">
        {t('meet.plans.subtitle')}
      </AppText>
      <View style={styles.row}>
        {plans.map(({ premium, icon, name, price, perks, open }) => {
          const ink = premium ? colors.premium : colors.primary;
          return (
            <Pressable
              key={name}
              accessibilityRole="button"
              onPress={open}
              style={[
                styles.card,
                {
                  borderRadius: radius.lg,
                  borderColor: premium ? colors.premiumFill : colors.primarySoft,
                  backgroundColor: premium ? colors.premiumSoft : colors.primarySoft,
                },
              ]}
            >
              <View
                style={[styles.mark, { borderRadius: radius.sm, backgroundColor: colors.surface }]}
              >
                <Ionicons name={icon} size={22} color={ink} />
              </View>
              <AppText variant="heading" color={premium ? 'premium' : 'primary'}>
                {`${t('meet.title')} ${name}`}
              </AppText>
              <AppText variant="heading">{storePrice(price)}</AppText>
              <AppText variant="caption" color="textSecondary">
                {t('meet.plans.perMonth')}
              </AppText>
              <View style={[styles.perks, { borderTopColor: colors.border }]}>
                {perks.map(([mark, text]) => (
                  <View key={text} style={styles.perk}>
                    <Ionicons name={mark} size={16} color={ink} />
                    <AppText variant="caption" style={styles.flex}>
                      {text}
                    </AppText>
                  </View>
                ))}
              </View>
              <View
                style={[
                  styles.view,
                  {
                    borderRadius: radius.md,
                    backgroundColor: premium ? colors.premiumFill : colors.primary,
                  },
                ]}
              >
                <AppText variant="bodyStrong" color={premium ? 'text' : 'textOnPrimary'}>
                  {t('meet.plans.view')}
                </AppText>
                <Ionicons
                  name={I18nManager.isRTL ? 'arrow-back' : 'arrow-forward'}
                  size={16}
                  color={premium ? colors.text : colors.textOnPrimary}
                />
              </View>
            </Pressable>
          );
        })}
      </View>
      <PlanFooter />
    </CloseScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', gap: 10 },
  card: { flex: 1, borderWidth: 1, padding: 12, gap: 6 },
  mark: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  perks: { flex: 1, gap: 14, paddingVertical: 14, borderTopWidth: 1, marginTop: 6 },
  perk: { flexDirection: 'row', gap: 8 },
  view: {
    flexDirection: 'row',
    gap: 6,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
