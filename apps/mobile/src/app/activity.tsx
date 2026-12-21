import { useInfiniteQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { type Href, router } from 'expo-router';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { PagedList } from '@/components/PagedList';
import { AppText } from '@/components/ui/AppText';
import { Chip } from '@/components/ui/Chip';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { CircleTile } from '@/features/circles/components';
import { useMyCircles } from '@/features/circles/queries';
import { useEvents } from '@/features/events/queries';
import { useFriends } from '@/features/friends/queries';
import { PlanCard } from '@/features/plans/PlanCard';
import { PostCard } from '@/features/posts/PostCard';
import { api, request } from '@/lib/api';
import { flattenPages, pagedQuery } from '@/lib/paging';
import { useTheme } from '@/theme/theme';

type Tab = 'circles' | 'liked' | 'plans';
const TABS: Tab[] = ['circles', 'liked', 'plans'];

const useLikedPosts = () =>
  useInfiniteQuery(
    pagedQuery(['posts', 'feed', 'liked'], (cursor) =>
      request(() => api.GET('/v1/posts/liked', { params: { query: { cursor, limit: 20 } } })),
    ),
  );
const useJoinedPlans = () =>
  useInfiniteQuery(
    pagedQuery(['plans', 'list', 'joined'], (cursor) =>
      request(() => api.GET('/v1/plans/joined', { params: { query: { cursor, limit: 20 } } })),
    ),
  );

const count = (query: { data?: { pages: { items: unknown[] }[] }; hasNextPage: boolean }) =>
  `${flattenPages(query.data).length}${query.hasNextPage ? '+' : ''}`;

/** How much there is of each thing: events are the ones attended. Photos come later. */
function ActivityStats({ circles }: { circles: ReturnType<typeof useMyCircles> }) {
  const { colors, layout, radius } = useTheme();
  const { t } = useTranslation();
  const people = useFriends();
  const events = useEvents({ going: true, when: 'past' });
  const stats = [
    {
      key: 'events',
      value: count(events),
      onPress: () => router.push('/tickets?tab=past' as Href),
    },
    { key: 'circles', value: count(circles) },
    { key: 'people', value: count(people), onPress: () => router.push('/connections') },
    { key: 'photos', value: '0' },
  ] as const;

  return (
    <View style={[styles.stats, { paddingHorizontal: layout.screenPadding }]}>
      {stats.map((stat) => (
        <Pressable
          key={stat.key}
          accessibilityRole={'onPress' in stat ? 'button' : 'text'}
          disabled={!('onPress' in stat)}
          onPress={'onPress' in stat ? stat.onPress : undefined}
          style={[
            styles.stat,
            {
              borderColor: colors.border,
              backgroundColor: colors.surface,
              borderRadius: radius.md,
            },
          ]}
        >
          <AppText variant="title">{stat.value}</AppText>
          <AppText variant="caption" color="textSecondary">
            {t(`activity.stats.${stat.key}`)}
          </AppText>
        </Pressable>
      ))}
    </View>
  );
}

/** What the person did: their circles, posts they liked, and plans they asked to join or are in. */
export default function ActivityScreen() {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>('circles');
  const { width } = useWindowDimensions();
  const circles = useMyCircles();
  const liked = useLikedPosts();
  const plans = useJoinedPlans();

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader
        title={t('activity.title')}
        right={
          <View style={[styles.private, { backgroundColor: colors.primarySoft }]}>
            <Ionicons name="lock-closed" size={14} color={colors.primary} />
            <AppText variant="caption" color="primary">
              {t('activity.private')}
            </AppText>
          </View>
        }
      />
      <ActivityStats circles={circles} />
      <View style={[styles.tabs, { paddingHorizontal: layout.screenPadding }]}>
        {TABS.map((key) => (
          <Chip
            key={key}
            label={t(`activity.tabs.${key}`)}
            selected={tab === key}
            onPress={() => setTab(key)}
          />
        ))}
      </View>
      {tab === 'circles' ? (
        <PagedList
          query={circles}
          keyOf={(circle) => circle.id}
          render={(circle) => (
            <CircleTile circle={circle} width={width - layout.screenPadding * 2} />
          )}
          emptyText={t('activity.empty.circles')}
        />
      ) : tab === 'liked' ? (
        <PagedList
          query={liked}
          keyOf={(post) => post.id}
          render={(post) => <PostCard post={post} />}
          emptyText={t('activity.empty.liked')}
        />
      ) : (
        <PagedList
          query={plans}
          keyOf={(plan) => plan.id}
          render={(plan) => <PlanCard plan={plan} />}
          emptyText={t('activity.empty.plans')}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  tabs: { flexDirection: 'row', gap: 8, paddingBottom: 10 },
  private: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  stats: { flexDirection: 'row', gap: 8, paddingBottom: 12 },
  stat: { flex: 1, alignItems: 'center', paddingVertical: 12, borderWidth: 1 },
});
