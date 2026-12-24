import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import {
  ActivityIndicator,
  I18nManager,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppModal } from '@/components/ui/AppModal';
import { AppText } from '@/components/ui/AppText';
import { Notice } from '@/components/ui/Notice';
import { errorKey } from '@/features/auth/errors';
import { useTheme } from '@/theme/theme';
import { timeLeft } from './logic';
import { useMeetStatus, useTravel, useTravelCities } from './queries';

const BADGE = '#241d38';
const GOLD = '#ffd074';

/** Travel Mode: pick another city of my country, or go back to my own. */
export function TravelSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { colors, radius, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const status = useMeetStatus().data;
  const cities = useTravelCities(visible);
  const travel = useTravel();

  const premium = status?.plus?.plan === 'premium';
  const current = status?.travel;
  const left = current?.endsAt ? timeLeft(current.endsAt) : null;
  // The free day is spent and nothing is running: choosing a city now leads to Premium.
  const spent = !premium && status?.travelTrialAvailable === false && !current;
  // What is true now, and what to know about it.
  const [headline, detail] = current
    ? [
        t('meet.travel.exploring', { city: current.city }),
        left ? t('meet.travel.trialRunning', left) : null,
      ]
    : premium
      ? [t('meet.travel.choose'), null]
      : spent
        ? [t('meet.travel.spent'), t('meet.travel.spentBody')]
        : [t('meet.travel.trial'), t('meet.travel.trialBody')];

  const openPremium = () => {
    onClose();
    router.push('/meet/premium');
  };

  const go = (cityId: string | null) => {
    if (cityId && spent) return openPremium();
    travel.mutate(cityId, { onSuccess: onClose });
  };

  return (
    <AppModal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable
        style={[styles.backdrop, { backgroundColor: colors.overlay }]}
        onPress={onClose}
        accessibilityLabel={t('common.close')}
      />
      <View
        style={[
          styles.sheet,
          {
            maxHeight: height * 0.9,
            backgroundColor: colors.background,
            // Over the shade, so that it also shows around the round corners.
            marginTop: -radius.xl,
            borderTopLeftRadius: radius.xl,
            borderTopRightRadius: radius.xl,
            paddingBottom: insets.bottom + 8,
          },
        ]}
      >
        <View style={styles.header}>
          <View style={styles.badge}>
            <Ionicons name="airplane" size={22} color={GOLD} />
          </View>
          <AppText variant="title" accessibilityRole="header" style={styles.flex}>
            {t('meet.travel.title')}
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            onPress={onClose}
            style={[
              styles.close,
              {
                width: layout.minTouchTarget,
                height: layout.minTouchTarget,
                backgroundColor: colors.surface,
              },
            ]}
          >
            <Ionicons name="close" size={22} color={colors.text} />
          </Pressable>
        </View>
        {premium ? (
          <AppText color="textSecondary">{headline}</AppText>
        ) : (
          <View
            style={[
              styles.offer,
              {
                borderRadius: radius.md,
                borderColor: colors.premiumFill,
                backgroundColor: colors.premiumSoft,
              },
            ]}
          >
            <AppText variant="bodyStrong">{headline}</AppText>
            {detail ? <AppText color="textSecondary">{detail}</AppText> : null}
            <Pressable
              accessibilityRole="button"
              onPress={openPremium}
              style={[
                styles.explore,
                { borderRadius: radius.sm, backgroundColor: colors.premiumFill },
              ]}
            >
              <Ionicons name="sparkles" size={16} color={colors.text} />
              <AppText variant="bodyStrong">{t('meet.travel.explore')}</AppText>
              <Ionicons
                name={I18nManager.isRTL ? 'arrow-back' : 'arrow-forward'}
                size={16}
                color={colors.text}
              />
            </Pressable>
          </View>
        )}
        {travel.isError ? <Notice tone="error" message={t(errorKey(travel.error))} /> : null}
        <AppText variant="bodyStrong" color="textSecondary">
          {t('meet.travel.cities')}
        </AppText>
        <ScrollView contentContainerStyle={styles.list}>
          {cities.isPending ? <ActivityIndicator color={colors.primary} /> : null}
          {cities.isError ? <Notice tone="error" message={t(errorKey(cities.error))} /> : null}
          {cities.data?.items.map((city, index) => (
            <Pressable
              key={city.id}
              accessibilityRole="button"
              accessibilityState={{ selected: current?.cityId === city.id }}
              disabled={travel.isPending}
              onPress={() => go(city.id)}
              style={[
                styles.city,
                {
                  backgroundColor: colors.surface,
                  borderRadius: radius.md,
                  borderColor: current?.cityId === city.id ? colors.primary : colors.border,
                },
              ]}
            >
              <View style={[styles.mark, { backgroundColor: colors.primarySoft }]}>
                {city.popular ? (
                  <AppText variant="bodyStrong" color="primary">
                    {String(index + 1)}
                  </AppText>
                ) : (
                  <Ionicons name="location-outline" size={18} color={colors.primary} />
                )}
              </View>
              <AppText variant="bodyStrong" style={styles.flex}>
                {city.name}
              </AppText>
              <Ionicons
                name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'}
                size={18}
                color={colors.textSecondary}
              />
            </Pressable>
          ))}
        </ScrollView>
        <Pressable
          accessibilityRole="button"
          disabled={travel.isPending}
          onPress={() => (current ? go(null) : onClose())}
          style={[styles.stay, { borderTopColor: colors.border }]}
        >
          <AppText variant="bodyStrong" color="primary">
            {t('meet.travel.stay')}
          </AppText>
        </Pressable>
      </View>
    </AppModal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1 },
  sheet: { paddingHorizontal: 20, paddingTop: 22, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  badge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: BADGE,
    borderWidth: 1.5,
    borderColor: GOLD,
  },
  close: { borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  offer: { borderWidth: 1, padding: 14, gap: 8 },
  explore: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 44,
  },
  list: { gap: 8 },
  city: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingHorizontal: 14,
    borderWidth: 1,
  },
  mark: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex: { flex: 1 },
  stay: { alignItems: 'center', justifyContent: 'center', minHeight: 52, borderTopWidth: 1 },
});
