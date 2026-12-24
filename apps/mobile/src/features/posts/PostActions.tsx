import Ionicons from '@expo/vector-icons/Ionicons';
import { type Href, router } from 'expo-router';
import { Pressable, Share, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { sayError } from '@/lib/say';
import { useTheme } from '@/theme/theme';
import { type Post, useLike } from './queries';

export const openPost = (id: string) => router.push(`/posts/${id}` as Href);

interface PostActionsProps {
  post: Post;
  /** On the post's own page the comments are already below. */
  full: boolean;
  shareable: boolean;
}

/** The foot of every post: who liked it, like, comments and share. */
export function PostActions({ post, full, shareable }: PostActionsProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const like = useLike();

  return (
    <>
      {post.likeCount > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('posts.seeLikes')}
          onPress={() => router.push(`/posts/${post.id}/likes` as Href)}
          hitSlop={8}
        >
          <AppText variant="bodyStrong" color="textSecondary">
            {t('posts.likeCount', { count: post.likeCount })}
          </AppText>
        </Pressable>
      ) : null}

      <View style={[styles.actions, { borderTopColor: colors.border }]}>
        <Pressable
          style={styles.action}
          accessibilityRole="button"
          accessibilityLabel={t(post.likedByMe ? 'posts.unlike' : 'posts.like')}
          accessibilityState={{ selected: post.likedByMe, busy: like.isPending }}
          disabled={like.isPending}
          onPress={() => like.mutate(post, { onError: sayError })}
          hitSlop={10}
        >
          <Ionicons
            name={post.likedByMe ? 'heart' : 'heart-outline'}
            size={22}
            color={post.likedByMe ? colors.danger : colors.textSecondary}
          />
          <AppText variant="bodyStrong" color={post.likedByMe ? 'danger' : 'textSecondary'}>
            {t('posts.like')}
          </AppText>
        </Pressable>
        <Pressable
          style={styles.action}
          accessibilityRole="button"
          accessibilityLabel={t('posts.comments')}
          disabled={full}
          onPress={() => openPost(post.id)}
          hitSlop={10}
        >
          <Ionicons name="chatbubble-outline" size={21} color={colors.textSecondary} />
          <AppText variant="bodyStrong" color="textSecondary">
            {post.commentCount}
          </AppText>
        </Pressable>
        <View style={styles.flex} />
        {post.isGlobal ? (
          <Ionicons
            name="globe-outline"
            size={18}
            color={colors.textSecondary}
            accessibilityLabel={t('posts.global')}
          />
        ) : null}
        {shareable ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('posts.share')}
            onPress={() =>
              void Share.share({
                message: post.body ? post.body.slice(0, 500) : t('posts.shareEmpty'),
              })
            }
            hitSlop={10}
          >
            <Ionicons name="share-outline" size={22} color={colors.textSecondary} />
          </Pressable>
        ) : null}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 24,
    minHeight: 40,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  action: { flexDirection: 'row', alignItems: 'center', gap: 7 },
});
