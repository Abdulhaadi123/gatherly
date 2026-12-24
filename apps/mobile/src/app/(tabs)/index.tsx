import Ionicons from '@expo/vector-icons/Ionicons';
import { useQueryClient } from '@tanstack/react-query';
import { type Href, router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
  I18nManager,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { ApiStatusCard } from '@/components/ApiStatusCard';
import { CreateButton } from '@/components/CreateButton';
import { AppText } from '@/components/ui/AppText';
import { RoundButton } from '@/components/ui/RoundButton';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { errorKey } from '@/features/auth/errors';
import { HomeEvents } from '@/features/events/HomeEvents';
import { FriendActivity } from '@/features/friends/FriendActivity';
import { clipToPlay, type FeedItem, mixFeed } from '@/features/home/feed';
import { firstName, partOfDay } from '@/features/home/greeting';
import { useUnreadCount } from '@/features/notifications/queries';
import { PlanFeedCard } from '@/features/plans/PlanFeedCard';
import { usePlans } from '@/features/plans/queries';
import { clipInView } from '@/features/posts/clips';
import { PostCard } from '@/features/posts/PostCard';
import { type Sort, useFeed } from '@/features/posts/queries';
import { useMe } from '@/features/profile/queries';
import { PICTURE_WINDOW, flattenPages } from '@/lib/paging';
import { prefs, usePrefs } from '@/lib/prefs';
import { useTheme } from '@/theme/theme';

const ICON = {
  morning: 'sunny-outline',
  afternoon: 'partly-sunny-outline',
  evening: 'moon-outline',
  night: 'cloudy-night-outline',
} as const;

const VIEWABILITY = { itemVisiblePercentThreshold: 50 };
const playClipInView = ({ viewableItems }: { viewableItems: { item: FeedItem }[] }) =>
  clipInView.set(clipToPlay(viewableItems.map((viewable) => viewable.item)));

/** Home: a greeting, ways in, and what people in the city post, share from events and plan. */
export default function HomeScreen() {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const client = useQueryClient();
  const me = useMe();
  const unread = useUnreadCount().data?.count ?? 0;
  const { globalPosts, exploreDismissed } = usePrefs();
  const [sort, setSort] = useState<Sort>('recommended');
  const feed = useFeed({ sort, global: globalPosts });
  const plans = usePlans();
  const items = mixFeed({
    posts: flattenPages(feed.data),
    plans: flattenPages(plans.data),
    sort,
    complete: feed.isSuccess && !feed.hasNextPage,
  });

  const part = partOfDay(new Date().getHours());

  const header = (
    <View style={styles.header}>
      <View style={styles.greetingRow}>
        <View style={styles.flex}>
          <View style={styles.greeting}>
            <Ionicons name={ICON[part]} size={20} color={colors.primary} />
            <AppText color="primary">{t(`home.greeting.${part}`)}</AppText>
          </View>
          <AppText variant="display" accessibilityRole="header" numberOfLines={1}>
            {firstName(me.data?.displayName ?? '')}
          </AppText>
        </View>
        <RoundButton
          icon="notifications-outline"
          label={t('header.notifications')}
          onPress={() => router.push('/notifications')}
        >
          {unread > 0 ? (
            <View style={[styles.badge, { backgroundColor: colors.danger }]}>
              <AppText variant="label" color="textOnPrimary" style={styles.badgeText}>
                {unread > 9 ? '9+' : String(unread)}
              </AppText>
            </View>
          ) : null}
        </RoundButton>
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/plans/new?friends=1' as Href)}
      >
        <Card style={styles.promo}>
          <View style={[styles.promoIcon, { backgroundColor: colors.primarySoft }]}>
            <Ionicons name="heart-outline" size={24} color={colors.primary} />
          </View>
          <View style={styles.flex}>
            <AppText variant="bodyStrong">{t('home.friendsPlan.title')}</AppText>
            <AppText variant="caption" color="textSecondary">
              {t('home.friendsPlan.body')}
            </AppText>
          </View>
          <Ionicons
            name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'}
            size={20}
            color={colors.textSecondary}
          />
        </Card>
      </Pressable>

      {exploreDismissed ? null : (
        <Card style={styles.explore}>
          <View style={styles.exploreTitle}>
            <AppText variant="bodyStrong" style={styles.flex}>
              {t('home.explore.title')}
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('home.explore.dismiss')}
              onPress={() => void prefs.set({ exploreDismissed: true })}
              hitSlop={12}
            >
              <Ionicons name="close" size={22} color={colors.textSecondary} />
            </Pressable>
          </View>
          <AppText color="textSecondary">{t('home.explore.body')}</AppText>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/discover?tab=circles' as Href)}
            hitSlop={10}
            style={styles.exploreAction}
          >
            <AppText variant="bodyStrong" color="primary">
              {t('home.explore.action')}
            </AppText>
            <Ionicons
              name={I18nManager.isRTL ? 'arrow-back' : 'arrow-forward'}
              size={18}
              color={colors.primary}
            />
          </Pressable>
        </Card>
      )}

      <FriendActivity />
      <HomeEvents />

      <View style={styles.sorts}>
        <Chip
          soft
          label={t('posts.sort.recommended')}
          selected={sort === 'recommended'}
          onPress={() => setSort('recommended')}
        />
        <Chip
          soft
          label={t('posts.sort.latest')}
          selected={sort === 'latest'}
          onPress={() => setSort('latest')}
        />
        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: globalPosts }}
          accessibilityLabel={t('home.globalPosts')}
          onPress={() => void prefs.set({ globalPosts: !globalPosts })}
          style={[
            styles.globe,
            {
              width: layout.minTouchTarget,
              height: layout.minTouchTarget,
            },
          ]}
        >
          <Ionicons
            name="globe-outline"
            size={22}
            color={globalPosts ? colors.primary : colors.text}
          />
        </Pressable>
      </View>
    </View>
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <FlatList
        windowSize={PICTURE_WINDOW}
        data={items}
        keyExtractor={(item) => item.id}
        onViewableItemsChanged={playClipInView}
        viewabilityConfig={VIEWABILITY}
        contentContainerStyle={{
          paddingHorizontal: layout.screenPadding,
          paddingBottom: layout.tabBarHeight + layout.meetButtonLift + insets.bottom + 90,
          gap: 12,
        }}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={header}
        refreshControl={
          <RefreshControl
            refreshing={feed.isRefetching && !feed.isFetchingNextPage}
            onRefresh={() => {
              void feed.refetch();
              void plans.refetch();
              void client.invalidateQueries({ queryKey: ['friends', 'activity'] });
            }}
            tintColor={colors.primary}
          />
        }
        onEndReached={() => {
          if (feed.hasNextPage && !feed.isFetchingNextPage) void feed.fetchNextPage();
          if (plans.hasNextPage && !plans.isFetchingNextPage) void plans.fetchNextPage();
        }}
        onEndReachedThreshold={0.5}
        renderItem={({ item }) =>
          item.type === 'post' ? <PostCard post={item.post} /> : <PlanFeedCard plan={item.plan} />
        }
        ListFooterComponent={
          feed.isFetchingNextPage ? (
            <ActivityIndicator color={colors.primary} style={{ margin: 16 }} />
          ) : undefined
        }
        ListEmptyComponent={
          feed.isPending ? (
            <ActivityIndicator color={colors.primary} style={{ margin: 32 }} />
          ) : feed.isError ? (
            <View style={styles.empty}>
              <AppText color="textSecondary" align="center">
                {t(errorKey(feed.error))}
              </AppText>
              <Button label={t('common.retry')} onPress={() => void feed.refetch()} />
              {__DEV__ ? <ApiStatusCard /> : null}
            </View>
          ) : (
            <View style={styles.empty}>
              <AppText variant="heading" align="center">
                {t('home.empty.title')}
              </AppText>
              <AppText color="textSecondary" align="center">
                {t('home.empty.body')}
              </AppText>
              <Button
                label={t('home.empty.action')}
                onPress={() => router.push('/posts/new' as Href)}
              />
            </View>
          )
        }
      />
      <CreateButton />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  header: { gap: 14, paddingTop: 12, paddingBottom: 2 },
  greetingRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 6 },
  greeting: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  badge: {
    position: 'absolute',
    top: -3,
    end: -3,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { lineHeight: 14, fontSize: 11 },
  promo: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  promoIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  explore: { gap: 8, alignItems: 'flex-start' },
  exploreAction: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  exploreTitle: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch', gap: 8 },
  sorts: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 4 },
  globe: { alignItems: 'center', justifyContent: 'center', marginStart: 'auto' },
  empty: { alignItems: 'center', gap: 12, paddingTop: 28, paddingHorizontal: 16 },
});
