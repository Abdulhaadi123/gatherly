import Ionicons from '@expo/vector-icons/Ionicons';
import { type Href, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { PagedList } from '@/components/PagedList';
import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { PostCard } from '@/features/posts/PostCard';
import { useCommentsOf, useMyComments } from '@/features/comments/queries';
import { useMyPosts, usePostsOf } from '@/features/posts/queries';
import { useTheme } from '@/theme/theme';

const TABS = [
  { key: 'posts', icon: 'newspaper-outline' },
  { key: 'comments', icon: 'chatbubble-ellipses-outline' },
] as const;
type Tab = (typeof TABS)[number]['key'];

/**
 * Posts and comments in two tabs: everything I wrote, or (with `userId`) what somebody else wrote
 * under their own name.
 */
export function ActivityScreen({ userId }: { userId?: string }) {
  const { colors, layout, radius } = useTheme();
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>('posts');
  const mine = userId === undefined;
  const myPosts = useMyPosts(undefined, mine);
  const theirPosts = usePostsOf(userId ?? '', !mine);
  // Comments are fetched once their tab is opened.
  const myComments = useMyComments(mine && tab === 'comments');
  const theirComments = useCommentsOf(userId ?? '', !mine && tab === 'comments');
  const posts = mine ? myPosts : theirPosts;
  const comments = mine ? myComments : theirComments;

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader title={t('profile.postsAndComments')} />
      <View style={[styles.tabs, { paddingHorizontal: layout.screenPadding }]}>
        {TABS.map(({ key, icon }) => {
          const active = key === tab;
          return (
            <Pressable
              key={key}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => setTab(key)}
              style={[
                styles.tab,
                {
                  borderRadius: radius.md,
                  minHeight: layout.minTouchTarget,
                  backgroundColor: active ? colors.primarySoft : colors.surface,
                  borderColor: active ? colors.primary : colors.border,
                },
              ]}
            >
              <Ionicons name={icon} size={18} color={active ? colors.primary : colors.text} />
              <AppText variant="bodyStrong" color={active ? 'primary' : 'text'}>
                {t(`profile.activityTabs.${key}`)}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      {tab === 'posts' ? (
        <PagedList
          key="posts"
          query={posts}
          keyOf={(post) => post.id}
          render={(post) => <PostCard post={post} />}
          emptyIcon="newspaper-outline"
          emptyTitle={t('profile.noPostsTitle')}
          emptyText={t(mine ? 'profile.noPosts' : 'profile.noPostsOf')}
        />
      ) : (
        <PagedList
          key="comments"
          query={comments}
          keyOf={(comment) => comment.id}
          render={(comment) => (
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                router.push(
                  (comment.planId
                    ? `/plans/${comment.planId}`
                    : `/posts/${comment.postId}`) as Href,
                )
              }
            >
              <Card style={styles.comment}>
                <AppText variant="caption" color="textSecondary" numberOfLines={1}>
                  {[comment.circleName, comment.snippet].filter(Boolean).join(' · ')}
                </AppText>
                <AppText variant="body">{comment.body || t('profile.pictureComment')}</AppText>
                <AppText variant="caption" color="textSecondary">
                  {new Date(comment.createdAt).toLocaleDateString(i18n.language, {
                    day: 'numeric',
                    month: 'short',
                  })}
                </AppText>
              </Card>
            </Pressable>
          )}
          emptyIcon="chatbubble-ellipses-outline"
          emptyTitle={t('profile.noCommentsTitle')}
          emptyText={t(mine ? 'profile.noComments' : 'profile.noCommentsOf')}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  tabs: { flexDirection: 'row', gap: 12, paddingBottom: 12 },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
  },
  comment: { gap: 6 },
});
