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

type Tab = 'posts' | 'plans' | 'circles';
const TABS: Tab[] = ['posts', 'plans', 'circles'];

// The keys start with 'posts','feed' and 'plans' so likes, deletes and cancels refresh these lists too.
const useMyPosts = () =>
  useInfiniteQuery(
    pagedQuery(['posts', 'feed', 'mine'], (cursor) =>
      request(() => api.GET('/v1/posts/mine', { params: { query: { cursor, limit: 20 } } })),
    ),
  );
const useMyPlans = () =>
  useInfiniteQuery(
    pagedQuery(['plans', 'list', 'mine'], (cursor) =>
      request(() => api.GET('/v1/plans/mine', { params: { query: { cursor, limit: 20 } } })),
    ),
  );

/** What the person made: their posts (anonymous ones too), plans and circles, to open or remove. */
export default function MyContentScreen() {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [tab, setTab] = useState<Tab>('posts');
  const posts = useMyPosts();
  const plans = useMyPlans();
  const circles = useMyCircles();

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader title={t('myContent.title')} />
      <View style={[styles.tabs, { paddingHorizontal: layout.screenPadding }]}>
        {TABS.map((key) => (
          <Chip
            key={key}
            label={t(`myContent.tabs.${key}`)}
            selected={tab === key}
            onPress={() => setTab(key)}
          />
        ))}
      </View>
      {tab === 'posts' ? (
        <PagedList
          query={posts}
          keyOf={(post) => post.id}
          render={(post) => <PostCard post={post} />}
          emptyText={t('myContent.empty.posts')}
        />
      ) : tab === 'plans' ? (
        <PagedList
          query={plans}
          keyOf={(plan) => plan.id}
          render={(plan) => <PlanCard plan={plan} />}
          emptyText={t('myContent.empty.plans')}
        />
      ) : (
        <PagedList
          query={circles}
          keyOf={(circle) => circle.id}
          render={(circle) => (
            <CircleTile circle={circle} width={width - layout.screenPadding * 2} />
          )}
          emptyText={t('myContent.empty.circles')}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  tabs: { flexDirection: 'row', gap: 8, paddingBottom: 10 },
});
