import Ionicons from '@expo/vector-icons/Ionicons';
import { type Href, router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { errorKey } from '@/features/auth/errors';
import { useMe } from '@/features/profile/queries';
import { cityName } from '@/lib/city';
import { flattenPages } from '@/lib/paging';
import { prefs, usePrefs } from '@/lib/prefs';
import { sayError } from '@/lib/say';
import { useTheme } from '@/theme/theme';
import { ACTIVITY_ICON, type Activity, progressMark, progressNote } from './logic';
import { PlanCard } from './PlanCard';
import { PlanDeck } from './PlanDeck';
import { DeckHint, PlanProgress } from './PlanProgress';
import { useDeck, usePlanProgress, usePlans, useResetSkips, useSkipCard } from './queries';

/** Ready-made starts for a city with no plans yet. */
const SUGGESTIONS: Activity[] = ['coffee', 'walk', 'games', 'work_study'];

/** The Plans tab of Discover: one waiting plan at a time, or a few easy ways to make one. */
export function CityPlans() {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const deck = useDeck();
  const skip = useSkipCard();
  const progress = usePlanProgress().data;
  const { planProgressSeen } = usePrefs();
  const reset = useResetSkips();
  const plans = flattenPages(deck.data);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = deck;

  const note = progress ? progressNote(progress, planProgressSeen) : null;
  const mark = note && progress && plans.length > 0 ? progressMark(progress) : null;
  // Said until they look at something else.
  useFocusEffect(
    useCallback(
      () => () => {
        if (mark) void prefs.set({ planProgressSeen: mark });
      },
      [mark],
    ),
  );

  // Fetch the next page while there are still a couple of cards to look at.
  const runningLow = plans.length < 3 && hasNextPage && !isFetchingNextPage;
  useEffect(() => {
    if (runningLow) void fetchNextPage();
  }, [runningLow, fetchNextPage]);

  return (
    <ScrollView
      contentContainerStyle={{
        gap: 12,
        // A lone card sits in the middle of what is left of the screen.
        flexGrow: 1,
        justifyContent: plans.length > 0 ? 'center' : 'flex-start',
        paddingBottom:
          layout.tabBarHeight +
          layout.meetButtonLift +
          insets.bottom +
          (plans.length > 0 ? 24 : 90),
      }}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={deck.isRefetching && !isFetchingNextPage}
          onRefresh={() => void deck.refetch()}
          tintColor={colors.primary}
        />
      }
    >
      <View style={{ paddingHorizontal: layout.screenPadding, gap: 12 }}>
        {deck.isPending || (plans.length === 0 && hasNextPage) ? (
          <ActivityIndicator color={colors.primary} style={{ margin: 32 }} />
        ) : deck.isError && plans.length === 0 ? (
          <View style={styles.empty}>
            <AppText color="textSecondary" align="center">
              {t(errorKey(deck.error))}
            </AppText>
            <Button label={t('common.retry')} onPress={() => void deck.refetch()} />
          </View>
        ) : plans.length > 0 ? (
          <>
            {progress && note ? <PlanProgress progress={progress} note={note} /> : null}
            <PlanDeck
              plans={plans}
              onSkip={(plan) => skip.mutate(plan.id, { onError: sayError })}
            />
            {note ? <DeckHint /> : null}
          </>
        ) : (
          <>
            <Starter />
            {deck.data?.pages.some((page) => page.hasSkipped) ? (
              <Button
                variant="secondary"
                label={t('plans.deck.again')}
                loading={reset.isPending}
                onPress={() => reset.mutate(undefined, { onError: sayError })}
              />
            ) : null}
          </>
        )}
      </View>
    </ScrollView>
  );
}

/** Nothing waiting: say so, and offer ready-made starts. */
function Starter() {
  const { colors, layout, radius } = useTheme();
  const { t } = useTranslation();
  const city = useMe().data?.city;
  const place = city ? cityName(city) : t('plans.empty.yourCity');

  return (
    <View
      style={[
        styles.starter,
        { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.lg },
      ]}
    >
      <View style={[styles.banner, { backgroundColor: colors.primarySoft }]}>
        <Ionicons name="megaphone-outline" size={18} color={colors.primary} />
        <AppText variant="bodyStrong" color="primary" style={styles.flex}>
          {t('plans.empty.banner', { city: place })}
        </AppText>
      </View>
      <View style={styles.starterBody}>
        <AppText variant="heading">{t('plans.empty.title', { city: place })}</AppText>
        <AppText color="textSecondary">{t('plans.empty.body')}</AppText>
        <View style={styles.suggestions}>
          {SUGGESTIONS.map((activity) => (
            <Pressable
              key={activity}
              accessibilityRole="button"
              onPress={() => router.push(`/plans/new?activity=${activity}` as Href)}
              style={[
                styles.suggestion,
                {
                  minHeight: layout.minTouchTarget,
                  borderRadius: radius.pill,
                  borderColor: colors.border,
                },
              ]}
            >
              <Ionicons name={ACTIVITY_ICON[activity]} size={18} color={colors.primary} />
              <AppText variant="bodyStrong">{t(`plans.suggestion.${activity}`)}</AppText>
            </Pressable>
          ))}
        </View>
        <Button
          label={t('plans.empty.action', { city: place })}
          onPress={() => router.push('/plans/new' as Href)}
        />
      </View>
    </View>
  );
}

/** A circle's plans, for its own page: the first pages, and a way for members to add one. */
export function CirclePlans({ circleId, canPost }: { circleId: string; canPost: boolean }) {
  const { t } = useTranslation();
  const list = usePlans(circleId);
  const plans = flattenPages(list.data);
  // Members-only circles keep their plans to themselves; the Posts tab already says so.
  if (list.isError || list.isPending || (plans.length === 0 && !canPost)) return null;

  return (
    <View style={styles.circle}>
      <AppText variant="heading">{t('plans.listTitle')}</AppText>
      {plans.map((plan) => (
        <PlanCard key={plan.id} plan={plan} />
      ))}
      {list.hasNextPage ? (
        <Button
          variant="secondary"
          label={t('plans.showMore')}
          loading={list.isFetchingNextPage}
          onPress={() => void list.fetchNextPage()}
        />
      ) : null}
      {canPost ? (
        <Button
          variant="secondary"
          label={t('plans.makeInCircle')}
          onPress={() => router.push(`/plans/new?circleId=${circleId}` as Href)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  empty: { alignItems: 'center', gap: 12, paddingTop: 24, paddingHorizontal: 24 },
  starter: { borderWidth: 1, overflow: 'hidden' },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  starterBody: { padding: 14, gap: 10 },
  suggestions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  suggestion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    paddingHorizontal: 14,
  },
  circle: { gap: 12, marginTop: 10 },
});
