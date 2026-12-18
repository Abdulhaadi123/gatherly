import { ApiError } from '@gatherly/api-client';
import { Ionicons } from '@expo/vector-icons';
import { type Href, router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { errorKey } from '@/features/auth/errors';
import { flattenPages } from '@/lib/paging';
import { useTheme } from '@/theme/theme';
import { PostCard } from './PostCard';
import { type Sort, useFeed } from './queries';

/** The Posts tab of a circle: write (members), sort, read. */
export function CirclePosts({ circleId, canPost }: { circleId: string; canPost: boolean }) {
  const { colors, radius, layout } = useTheme();
  const { t } = useTranslation();
  const [sort, setSort] = useState<Sort>('latest');
  const feed = useFeed({ circleId, sort });
  const posts = flattenPages(feed.data);

  if (feed.error instanceof ApiError && feed.error.code === 'members_only') {
    return (
      <View style={styles.message}>
        <Ionicons name="lock-closed-outline" size={32} color={colors.textSecondary} />
        <AppText color="textSecondary" align="center">
          {t('errors.members_only')}
        </AppText>
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      {canPost ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push(`/posts/new?circleId=${circleId}` as Href)}
          style={[
            styles.write,
            {
              minHeight: layout.minTouchTarget + 4,
              borderRadius: radius.lg,
              borderColor: colors.border,
              backgroundColor: colors.surface,
            },
          ]}
        >
          <Ionicons name="create-outline" size={20} color={colors.primary} />
          <AppText color="textSecondary">{t('posts.writePrompt')}</AppText>
        </Pressable>
      ) : null}

      {canPost ? (
        <Button
          variant="tonal"
          label={t('plans.makeInCircle')}
          onPress={() => router.push(`/plans/new?circleId=${circleId}` as Href)}
        />
      ) : null}

      <View style={styles.sorts}>
        <Chip
          label={t('posts.sort.latest')}
          selected={sort === 'latest'}
          onPress={() => setSort('latest')}
        />
        <Chip
          label={t('posts.sort.recommended')}
          selected={sort === 'recommended'}
          onPress={() => setSort('recommended')}
        />
      </View>

      {feed.isPending ? <ActivityIndicator color={colors.primary} style={styles.spinner} /> : null}
      {feed.isError ? (
        <View style={styles.message}>
          <AppText color="textSecondary" align="center">
            {t(errorKey(feed.error))}
          </AppText>
          <Button
            label={t('common.retry')}
            variant="secondary"
            onPress={() => void feed.refetch()}
          />
        </View>
      ) : null}
      {feed.isSuccess && posts.length === 0 ? (
        <AppText color="textSecondary" align="center" style={styles.spinner}>
          {t('posts.emptyCircle')}
        </AppText>
      ) : null}
      {posts.map((post) => (
        <PostCard key={post.id} post={post} />
      ))}
      {feed.hasNextPage ? (
        <Button
          variant="secondary"
          label={t('posts.showMore')}
          loading={feed.isFetchingNextPage}
          onPress={() => void feed.fetchNextPage()}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  write: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    paddingHorizontal: 14,
  },
  sorts: { flexDirection: 'row', gap: 8 },
  spinner: { marginTop: 24 },
  message: { alignItems: 'center', gap: 12, paddingTop: 28, paddingHorizontal: 12 },
});
