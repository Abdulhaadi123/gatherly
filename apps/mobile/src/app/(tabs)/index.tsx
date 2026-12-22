import { Ionicons } from '@expo/vector-icons';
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
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { errorKey } from '@/features/auth/errors';
import { HomeEvents } from '@/features/events/HomeEvents';
import { firstName, partOfDay } from '@/features/home/greeting';
import { useUnreadCount } from '@/features/notifications/queries';
import { PostCard } from '@/features/posts/PostCard';
import { type Sort, useFeed } from '@/features/posts/queries';
import { useMe } from '@/features/profile/queries';
import { flattenPages } from '@/lib/paging';
import { prefs, usePrefs } from '@/lib/prefs';
import { useTheme } from '@/theme/theme';

const ICON = {
  morning: 'sunny-outline',
  afternoon: 'partly-sunny-outline',
  evening: 'moon-outline',
} as const;

/** Home: a greeting, ways in, and the activity feed of the person's city. */
export default function HomeScreen() {
  const { colors, layout, shadow } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const me = useMe();
  const unread = useUnreadCount().data?.count ?? 0;
  const { globalPosts, exploreDismissed } = usePrefs();
  const [sort, setSort] = useState<Sort>('recommended');
  const feed = useFeed({ sort, global: globalPosts });
  const posts = flattenPages(feed.data);

  const part = partOfDay(new Date().getHours());
  const bell = layout.minTouchTarget + 8;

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
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('header.notifications')}
          onPress={() => router.push('/notifications')}
          style={[
            styles.round,
            shadow.card,
            { width: bell, height: bell, borderRadius: bell / 2, backgroundColor: colors.surface },
          ]}
        >
          <Ionicons name="notifications-outline" size={24} color={colors.text} />
          {unread > 0 ? (
            <View style={[styles.badge, { backgroundColor: colors.danger }]}>
              <AppText variant="label" color="textOnPrimary" style={styles.badgeText}>
                {unread > 9 ? '9+' : String(unread)}
              </AppText>
            </View>
          ) : null}
        </Pressable>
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
          <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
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
              borderRadius: layout.minTouchTarget / 2,
              backgroundColor: globalPosts ? colors.primary : colors.surface,
              borderColor: globalPosts ? colors.primary : colors.border,
            },
          ]}
        >
          <Ionicons
            name="globe-outline"
            size={22}
            color={globalPosts ? colors.textOnPrimary : colors.text}
          />
        </Pressable>
      </View>
    </View>
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <FlatList
        data={posts}
        keyExtractor={(post) => post.id}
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
            onRefresh={() => void feed.refetch()}
            tintColor={colors.primary}
          />
        }
        onEndReached={() =>
          feed.hasNextPage && !feed.isFetchingNextPage && void feed.fetchNextPage()
        }
        onEndReachedThreshold={0.5}
        renderItem={({ item }) => <PostCard post={item} />}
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
  round: { alignItems: 'center', justifyContent: 'center' },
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
  globe: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, marginStart: 'auto' },
  empty: { alignItems: 'center', gap: 12, paddingTop: 28, paddingHorizontal: 16 },
});
