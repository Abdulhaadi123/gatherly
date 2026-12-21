import { Ionicons } from '@expo/vector-icons';
import { type Href, router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { CreateButton } from '@/components/CreateButton';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { ChoiceSheet } from '@/components/ui/ChoiceSheet';
import { UnderlineTabs } from '@/components/ui/UnderlineTabs';
import { useUnreadCount } from '@/features/notifications/queries';
import {
  CIRCLE_CATEGORIES,
  type CircleCategory,
  categoryLabelKey,
} from '@/features/circles/categories';
import { CircleTile } from '@/features/circles/components';
import { CityEvents } from '@/features/events/EventList';
import { CityPlans } from '@/features/plans/PlanLists';
import { useDiscoverCircles, useMyCircles } from '@/features/circles/queries';
import { flattenPages } from '@/lib/paging';
import { useTheme } from '@/theme/theme';

type Tab = 'plans' | 'events' | 'circles' | 'thrift';
const TABS: Tab[] = ['plans', 'events', 'circles', 'thrift'];
const GAP = 14;
const ALL = 'ALL';

/** Discover: what is happening around the person. Circles and plans are live; events and thrift arrive with their features. */
export default function DiscoverScreen() {
  const { colors, layout, shadow } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  // The tab lives in the address, so a link (Home's "Explore circles") can ask for one.
  const asked = useLocalSearchParams<{ tab?: string }>().tab;
  const tab = TABS.find((key) => key === asked) ?? 'plans';
  const setTab = (next: Tab) => router.setParams({ tab: next });
  const [category, setCategory] = useState<CircleCategory | undefined>();
  const [filtering, setFiltering] = useState(false);
  const unread = useUnreadCount().data?.count ?? 0;

  const circles = useDiscoverCircles({ category });
  const mine = useMyCircles();
  const items = flattenPages(circles.data);
  const myCount = mine.data?.pages[0]?.items.length ?? 0;

  const tileWidth = useMemo(
    () => Math.floor((width - layout.screenPadding * 2 - GAP) / 2),
    [width, layout.screenPadding],
  );
  const bell = layout.minTouchTarget + 4;
  const categoryOptions = [
    { id: ALL, label: t('circles.allCategories') },
    ...CIRCLE_CATEGORIES.map((c) => ({ id: c, label: t(categoryLabelKey(c)) })),
  ];

  const header = (
    <View>
      <View style={[styles.titleRow, { paddingHorizontal: layout.screenPadding }]}>
        <AppText variant="display" accessibilityRole="header">
          {t('discover.title')}
        </AppText>
        <View style={styles.headerActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('search.open')}
            onPress={() => router.push('/search' as Href)}
            style={[
              styles.round,
              shadow.card,
              {
                width: bell,
                height: bell,
                borderRadius: bell / 2,
                backgroundColor: colors.surface,
              },
            ]}
          >
            <Ionicons name="search" size={22} color={colors.text} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('events.tickets')}
            onPress={() => router.push('/tickets' as Href)}
            style={[
              styles.round,
              shadow.card,
              {
                width: bell,
                height: bell,
                borderRadius: bell / 2,
                backgroundColor: colors.surface,
              },
            ]}
          >
            <Ionicons name="ticket-outline" size={22} color={colors.text} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('header.notifications')}
            onPress={() => router.push('/notifications')}
            style={[
              styles.round,
              shadow.card,
              {
                width: bell,
                height: bell,
                borderRadius: bell / 2,
                backgroundColor: colors.surface,
              },
            ]}
          >
            <Ionicons name="notifications-outline" size={22} color={colors.text} />
            {unread > 0 ? <View style={[styles.dot, { backgroundColor: colors.danger }]} /> : null}
          </Pressable>
        </View>
      </View>

      <View style={[styles.tabs, { paddingEnd: layout.screenPadding }]}>
        <View style={styles.flex}>
          <UnderlineTabs
            tabs={TABS}
            selected={tab}
            onSelect={setTab}
            label={(key) => t(`discover.tabs.${key}`)}
            inset={layout.screenPadding}
          />
        </View>
        {tab !== 'thrift' ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(`search.within.${tab}`)}
            onPress={() => router.push(`/search?tab=${tab}` as Href)}
            style={[
              styles.round,
              shadow.card,
              {
                width: layout.minTouchTarget,
                height: layout.minTouchTarget,
                borderRadius: layout.minTouchTarget / 2,
                backgroundColor: colors.surface,
              },
            ]}
          >
            <Ionicons name="filter" size={20} color={colors.text} />
          </Pressable>
        ) : null}
      </View>

      {tab === 'circles' ? (
        <View style={{ paddingHorizontal: layout.screenPadding }}>
          {myCount > 0 ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/circles/mine')}
              style={[
                styles.mineRow,
                { borderColor: colors.border, backgroundColor: colors.surface },
              ]}
            >
              <Ionicons name="albums-outline" size={20} color={colors.primary} />
              <AppText variant="bodyStrong" style={styles.flex}>
                {t('circles.yourCircles')}
              </AppText>
              <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
            </Pressable>
          ) : null}
          <View style={styles.sectionRow}>
            <AppText variant="heading" style={styles.flex}>
              {category ? t(categoryLabelKey(category)) : t('circles.suggested')}
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('circles.filter')}
              onPress={() => setFiltering(true)}
              hitSlop={8}
            >
              <Ionicons
                name="options-outline"
                size={22}
                color={category ? colors.primary : colors.text}
              />
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      {tab === 'circles' ? (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          numColumns={2}
          columnWrapperStyle={{ gap: GAP, paddingHorizontal: layout.screenPadding }}
          ListHeaderComponent={header}
          contentContainerStyle={{
            gap: 22,
            paddingBottom: layout.tabBarHeight + layout.meetButtonLift + insets.bottom + 90,
          }}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={circles.isRefetching && !circles.isFetchingNextPage}
              onRefresh={() => {
                void circles.refetch();
                void mine.refetch();
              }}
              tintColor={colors.primary}
            />
          }
          onEndReached={() =>
            circles.hasNextPage && !circles.isFetchingNextPage && void circles.fetchNextPage()
          }
          onEndReachedThreshold={0.5}
          renderItem={({ item }) => <CircleTile circle={item} width={tileWidth} />}
          ListFooterComponent={
            circles.isFetchingNextPage ? (
              <ActivityIndicator color={colors.primary} style={{ margin: 16 }} />
            ) : undefined
          }
          ListEmptyComponent={
            circles.isPending ? (
              <ActivityIndicator color={colors.primary} style={{ margin: 32 }} />
            ) : circles.isError ? (
              <View style={styles.empty}>
                <AppText color="textSecondary" align="center">
                  {t('errors.network')}
                </AppText>
                <Button label={t('common.retry')} onPress={() => void circles.refetch()} />
              </View>
            ) : (
              <View style={styles.empty}>
                <AppText variant="heading" align="center">
                  {t('circles.emptyTitle')}
                </AppText>
                <AppText color="textSecondary" align="center">
                  {t('circles.emptyBody')}
                </AppText>
                <Button label={t('circles.startOne')} onPress={() => router.push('/circles/new')} />
              </View>
            )
          }
        />
      ) : tab === 'plans' ? (
        <CityPlans header={header} />
      ) : tab === 'events' ? (
        <CityEvents header={header} />
      ) : (
        <View style={styles.flex}>
          {header}
          <View style={styles.empty}>
            <AppText variant="heading" align="center">
              {t(`discover.soon.${tab}.title`)}
            </AppText>
            <AppText color="textSecondary" align="center">
              {t(`discover.soon.${tab}.body`)}
            </AppText>
          </View>
        </View>
      )}

      <CreateButton />

      <ChoiceSheet
        visible={filtering}
        title={t('circles.filter')}
        options={categoryOptions}
        selected={[category ?? ALL]}
        onChange={([picked]) =>
          setCategory(picked === ALL ? undefined : (picked as CircleCategory))
        }
        onClose={() => setFiltering(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
  },
  headerActions: { flexDirection: 'row', gap: 10 },
  round: { alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 10, end: 11, width: 9, height: 9, borderRadius: 5 },
  tabs: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  mineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
    minHeight: 48,
    marginBottom: 12,
  },
  sectionRow: { flexDirection: 'row', alignItems: 'center', paddingBottom: 14, gap: 8 },
  empty: { alignItems: 'center', gap: 12, paddingTop: 40, paddingHorizontal: 24 },
});
