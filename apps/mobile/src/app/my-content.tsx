import { useInfiniteQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { PagedList } from '@/components/PagedList';
import { Chip } from '@/components/ui/Chip';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { PlanCard } from '@/features/plans/PlanCard';
import { PostCard } from '@/features/posts/PostCard';
import { api, request } from '@/lib/api';
import { pagedQuery } from '@/lib/paging';
import { useTheme } from '@/theme/theme';

type Tab = 'plans' | 'circlePosts' | 'feedPosts';
const TABS: Tab[] = ['plans', 'circlePosts', 'feedPosts'];

// The keys start with 'posts','feed' and 'plans' so likes, deletes and cancels refresh these lists too.
const useMyPosts = (where: 'feed' | 'circle') =>
  useInfiniteQuery(
    pagedQuery(['posts', 'feed', 'mine', where], (cursor) =>
      request(() =>
        api.GET('/v1/posts/mine', { params: { query: { in: where, cursor, limit: 20 } } }),
      ),
    ),
  );
const useMyPlans = () =>
  useInfiniteQuery(
    pagedQuery(['plans', 'list', 'mine'], (cursor) =>
      request(() => api.GET('/v1/plans/mine', { params: { query: { cursor, limit: 20 } } })),
    ),
  );

/** What the person made: their plans and their posts (anonymous ones too), to open or remove. */
export default function MyContentScreen() {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const asked = useLocalSearchParams<{ tab?: string }>().tab;
  const [tab, setTab] = useState<Tab>(TABS.find((key) => key === asked) ?? 'plans');
  const plans = useMyPlans();
  const circlePosts = useMyPosts('circle');
  const feedPosts = useMyPosts('feed');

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
      {tab === 'plans' ? (
        <PagedList
          query={plans}
          keyOf={(plan) => plan.id}
          render={(plan) => <PlanCard plan={plan} />}
          emptyText={t('myContent.empty.plans')}
        />
      ) : (
        <PagedList
          key={tab}
          query={tab === 'circlePosts' ? circlePosts : feedPosts}
          keyOf={(post) => post.id}
          render={(post) => <PostCard post={post} />}
          emptyText={t(`myContent.empty.${tab}`)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  tabs: { flexDirection: 'row', gap: 8, paddingBottom: 10 },
});
