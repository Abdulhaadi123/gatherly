import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { RangeSlider } from '@/components/ui/RangeSlider';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { errorKey } from '@/features/auth/errors';
import {
  AGE_MIN,
  AGE_OPEN,
  type AgeRange,
  boostAges,
  moveEnd,
  storePrice,
  timeLeft,
} from '@/features/meet/logic';
import { useMeetStatus, useStartBoost } from '@/features/meet/queries';
import { PREMIUM, PRICES, STORE_READY } from '@/features/meet/store';
import { useTheme } from '@/theme/theme';

const AUDIENCES = ['everyone', 'women', 'men'] as const;
/** The banner stays dark and gold in both themes. */
const BANNER = 'linear-gradient(135deg, #43301a, #1f1a22)';
const GOLD = 'linear-gradient(160deg, #ffe08a, #ff9d3c)';
const CREAM = '#FFF1D0';

/** "Boost me": who should see me first, and how the running boost is doing. */
export default function BoostScreen() {
  const { colors, layout, radius } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const meet = useMeetStatus();
  const status = meet.data;
  const start = useStartBoost();
  const [audience, setAudience] = useState<(typeof AUDIENCES)[number]>('everyone');
  const [ages, setAges] = useState<AgeRange>({ min: AGE_MIN, max: 30 });

  const boost = status?.boost;
  const hours = PREMIUM.boostHours;
  const open = ages.max === AGE_OPEN;
  const ageLabel =
    open && ages.min === AGE_MIN
      ? t('meet.boost.everyone')
      : open
        ? `${ages.min}+`
        : `${ages.min}–${ages.max}`;

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader title={t('meet.boost.title')} />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingHorizontal: layout.screenPadding }]}
      >
        <View
          style={[styles.banner, { borderRadius: radius.lg, experimental_backgroundImage: BANNER }]}
        >
          <View style={styles.halo}>
            <View style={[styles.bolt, { experimental_backgroundImage: GOLD }]}>
              <Ionicons name="flash" size={38} color="#3a2408" />
            </View>
          </View>
          <AppText variant="display" align="center" style={[styles.cream, styles.headline]}>
            {t('meet.boost.headline')}
          </AppText>
          <AppText align="center" style={styles.cream}>
            {t('meet.boost.body', { hours })}
          </AppText>
          <AppText align="center" style={styles.cream}>
            {t('meet.boost.private')}
          </AppText>
        </View>

        {boost ? (
          <Card style={styles.card}>
            <AppText variant="heading" color="primary">
              {t('meet.boost.running')}
            </AppText>
            <AppText>{t('meet.boost.endsIn', timeLeft(boost.endsAt))}</AppText>
            <AppText>{t('meet.boost.shown', { count: boost.impressions })}</AppText>
            <AppText>{t('meet.boost.likes', { count: boost.likesGained })}</AppText>
            <AppText>{t('meet.boost.passes', { count: boost.passesGained })}</AppText>
          </Card>
        ) : (
          <Card style={styles.card}>
            <AppText variant="heading">{t('meet.boost.audience')}</AppText>
            <View style={styles.segments} accessibilityRole="radiogroup">
              {AUDIENCES.map((value) => {
                const selected = audience === value;
                return (
                  <Pressable
                    key={value}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected }}
                    onPress={() => setAudience(value)}
                    style={[
                      styles.segment,
                      {
                        borderRadius: radius.md,
                        borderColor: selected ? colors.primary : 'transparent',
                        backgroundColor: selected ? colors.primarySoft : 'transparent',
                      },
                    ]}
                  >
                    <AppText variant="bodyStrong" color={selected ? 'primary' : 'textSecondary'}>
                      {t(`meet.boost.${value}`)}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.line}>
              <AppText variant="bodyStrong" style={styles.flex}>
                {t('meet.boost.ages')}
              </AppText>
              <AppText variant="bodyStrong" color="primary">
                {ageLabel}
              </AppText>
            </View>
            <RangeSlider
              lower={AGE_MIN}
              upper={AGE_OPEN}
              value={ages}
              onChange={(end, to) => setAges((now) => moveEnd(now, end, to))}
              label={(end) => t(end === 'min' ? 'meet.boost.youngest' : 'meet.boost.oldest')}
            />
            <View style={styles.line}>
              <AppText variant="caption" color="textSecondary" style={styles.flex}>
                {String(AGE_MIN)}
              </AppText>
              <AppText variant="caption" color="textSecondary">
                {t('meet.boost.everyone')}
              </AppText>
            </View>
            <View style={[styles.results, { borderTopColor: colors.border }]}>
              <View
                style={[
                  styles.chart,
                  { borderRadius: radius.sm, backgroundColor: colors.primarySoft },
                ]}
              >
                <Ionicons name="stats-chart" size={22} color={colors.primary} />
              </View>
              <View style={styles.flex}>
                <AppText variant="bodyStrong">{t('meet.boost.results')}</AppText>
                <AppText color="textSecondary">{t('meet.boost.resultsBody')}</AppText>
              </View>
            </View>
          </Card>
        )}
        {start.isError ? <Notice tone="error" message={t(errorKey(start.error))} /> : null}
        <Button
          variant="secondary"
          label={t('meet.boost.refresh')}
          loading={meet.isRefetching}
          onPress={() => void meet.refetch()}
        />
      </ScrollView>

      {boost ? null : (
        <View
          style={[
            styles.footer,
            {
              backgroundColor: colors.surface,
              borderTopColor: colors.border,
              paddingHorizontal: layout.screenPadding,
              paddingBottom: insets.bottom + 12,
            },
          ]}
        >
          {status?.boostReady ? (
            <Button
              icon="flash"
              label={t('meet.boost.start')}
              loading={start.isPending}
              onPress={() => start.mutate({ audience, ...boostAges(ages) })}
            />
          ) : (
            <>
              <AppText variant="caption" color="textSecondary" align="center">
                {t('meet.boost.oneTime', { hours })}
              </AppText>
              {STORE_READY ? null : (
                <AppText variant="caption" color="textSecondary" align="center">
                  {t('meet.plus.soon')}
                </AppText>
              )}
              <Button
                icon="flash"
                label={t('meet.boost.buy', { price: storePrice(PRICES.boost) })}
                disabled={!STORE_READY}
                // Buying is wired up when the store accounts exist (see store.ts).
                onPress={() => undefined}
              />
            </>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  content: { gap: 14, paddingTop: 4, paddingBottom: 16 },
  banner: { alignItems: 'center', gap: 8, padding: 20 },
  halo: {
    padding: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255, 208, 116, 0.3)',
    backgroundColor: 'rgba(255, 208, 116, 0.12)',
  },
  headline: { fontSize: 26, lineHeight: 32 },
  bolt: {
    width: 76,
    height: 76,
    borderRadius: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cream: { color: CREAM },
  card: { gap: 12 },
  segments: { flexDirection: 'row', gap: 8 },
  segment: {
    flex: 1,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  line: { flexDirection: 'row', alignItems: 'center' },
  results: { flexDirection: 'row', gap: 12, borderTopWidth: 1, paddingTop: 14 },
  chart: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  footer: { borderTopWidth: 1, paddingTop: 10, gap: 8 },
});
