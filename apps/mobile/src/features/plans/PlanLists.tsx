import { Ionicons } from '@expo/vector-icons';
import { type Href, router } from 'expo-router';
import { type ReactElement } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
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
import { useTheme } from '@/theme/theme';
import { ACTIVITY_ICON, type Activity } from './logic';
import { PlanCard } from './PlanCard';
import { usePlans } from './queries';

/** Ready-made starts for a city with no plans yet. */
const SUGGESTIONS: Activity[] = ['coffee', 'walk', 'games', 'work_study'];

/** The Plans tab of Discover: the city's plans, or a few easy ways to make the first one. */
export function CityPlans({ header }: { header: ReactElement }) {
  const { colors, layout, radius } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const list = usePlans();
  const city = useMe().data?.city;
  const place = city ? cityName(city) : t('plans.empty.yourCity');

  return (
    <FlatList
      data={flattenPages(list.data)}
      keyExtractor={(plan) => plan.id}
      contentContainerStyle={{
        gap: 12,
        paddingBottom: layout.tabBarHeight + layout.meetButtonLift + insets.bottom + 90,
      }}
      showsVerticalScrollIndicator={false}
      ListHeaderComponent={header}
      refreshControl={
        <RefreshControl
          refreshing={list.isRefetching && !list.isFetchingNextPage}
          onRefresh={() => void list.refetch()}
          tintColor={colors.primary}
        />
      }
      onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && void list.fetchNextPage()}
      onEndReachedThreshold={0.5}
      renderItem={({ item }) => (
        <View style={{ paddingHorizontal: layout.screenPadding }}>
          <PlanCard plan={item} />
        </View>
      )}
      ListFooterComponent={
        list.isFetchingNextPage ? (
          <ActivityIndicator color={colors.primary} style={{ margin: 16 }} />
        ) : undefined
      }
      ListEmptyComponent={
        list.isPending ? (
          <ActivityIndicator color={colors.primary} style={{ margin: 32 }} />
        ) : list.isError ? (
          <View style={styles.empty}>
            <AppText color="textSecondary" align="center">
              {t(errorKey(list.error))}
            </AppText>
            <Button label={t('common.retry')} onPress={() => void list.refetch()} />
          </View>
        ) : (
          <View style={{ paddingHorizontal: layout.screenPadding }}>
            <View
              style={[
                styles.starter,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  borderRadius: radius.lg,
                },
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
          </View>
        )
      }
    />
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
