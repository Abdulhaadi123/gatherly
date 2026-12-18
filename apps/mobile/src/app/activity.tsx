import { useInfiniteQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { PagedList } from '@/components/PagedList';
import { Chip } from '@/components/ui/Chip';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { CircleTile } from '@/features/circles/components';
import { useMyCircles } from '@/features/circles/queries';
import { PlanCard } from '@/features/plans/PlanCard';
import { PostCard } from '@/features/posts/PostCard';
import { api, request } from '@/lib/api';
import { pagedQuery } from '@/lib/paging';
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
      <ScreenHeader title={t('activity.title')} />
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
});
