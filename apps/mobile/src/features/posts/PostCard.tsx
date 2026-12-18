import { Ionicons } from '@expo/vector-icons';
import { type Href, router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, Share, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { ZoomableImage } from '@/components/ui/ZoomableImage';
import { errorKey } from '@/features/auth/errors';
import { cityName } from '@/lib/city';
import { useTheme } from '@/theme/theme';
import { AuthorAvatar, useAge } from './parts';
import { PollView } from './PollView';
import { ReportSheet } from './ReportSheet';
import { type Post, useDeletePost, useLike } from './queries';

interface PostCardProps {
  post: Post;
  /** On the post's own page: the whole text, and the card does not open anything. */
  full?: boolean;
  onDeleted?: () => void;
}

/** One post: who wrote it, what they wrote, and like / comment / share. */
export function PostCard({ post, full = false, onDeleted }: PostCardProps) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  const age = useAge();
  const like = useLike();
  const remove = useDeletePost();
  const [reporting, setReporting] = useState(false);

  const open = () => router.push(`/posts/${post.id}` as Href);
  const name = post.author?.displayName ?? t('posts.anonymousAuthor');
  const where = [age(post.createdAt), post.city ? cityName(post.city) : null]
    .filter(Boolean)
    .join(' · ');

  function menu() {
    Alert.alert(
      t('posts.options'),
      undefined,
      post.isMine
        ? [
            { text: t('common.cancel'), style: 'cancel' },
            {
              text: t('posts.delete'),
              style: 'destructive',
              onPress: () =>
                Alert.alert(t('posts.deleteTitle'), t('posts.deleteBody'), [
                  { text: t('common.cancel'), style: 'cancel' },
                  {
                    text: t('posts.delete'),
                    style: 'destructive',
                    onPress: () =>
                      remove.mutate(post.id, {
                        onSuccess: onDeleted,
                        onError: (e) => Alert.alert(t(errorKey(e))),
                      }),
                  },
                ]),
            },
          ]
        : [
            { text: t('common.cancel'), style: 'cancel' },
            { text: t('posts.report'), style: 'destructive', onPress: () => setReporting(true) },
          ],
    );
  }

  return (
    <Card elevated style={styles.card}>
      <View style={styles.header}>
        <Pressable
          style={styles.author}
          disabled={!post.author}
          accessibilityRole="button"
          accessibilityLabel={name}
          onPress={() =>
            post.author && router.push({ pathname: '/users/[id]', params: { id: post.author.id } })
          }
        >
          <AuthorAvatar author={post.author} />
          <View style={styles.flex}>
            <View style={styles.nameRow}>
              <AppText variant="bodyStrong" numberOfLines={1} style={styles.shrink}>
                {name}
              </AppText>
              {post.author?.isNew && !post.isAnonymous ? (
                <View
                  style={[
                    styles.badge,
                    { backgroundColor: colors.primarySoft, borderRadius: radius.pill },
                  ]}
                >
                  <AppText variant="label" color="primary">
                    {t('posts.newHere')}
                  </AppText>
                </View>
              ) : null}
            </View>
            <AppText variant="caption" color="textSecondary" numberOfLines={1}>
              {where}
              {post.isMine && post.isAnonymous ? ` · ${t('posts.onlyYouSeeName')}` : ''}
            </AppText>
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('posts.options')}
          onPress={menu}
          hitSlop={10}
        >
          <Ionicons name="ellipsis-horizontal" size={22} color={colors.textSecondary} />
        </Pressable>
      </View>

      {post.body ? (
        <Pressable disabled={full} onPress={open}>
          <AppText numberOfLines={full ? undefined : 8}>{post.body}</AppText>
        </Pressable>
      ) : null}
      {post.imageUrls.map((uri) => (
        <ZoomableImage key={uri} uri={uri} />
      ))}
      <PollView post={post} />

      <View style={styles.actions}>
        <View style={styles.action}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(post.likedByMe ? 'posts.unlike' : 'posts.like')}
            accessibilityState={{ selected: post.likedByMe, busy: like.isPending }}
            disabled={like.isPending}
            onPress={() => like.mutate(post, { onError: (e) => Alert.alert(t(errorKey(e))) })}
            hitSlop={10}
          >
            <Ionicons
              name={post.likedByMe ? 'heart' : 'heart-outline'}
              size={24}
              color={post.likedByMe ? colors.danger : colors.text}
            />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('posts.seeLikes')}
            disabled={post.likeCount === 0}
            onPress={() => router.push(`/posts/${post.id}/likes` as Href)}
            hitSlop={10}
          >
            <AppText variant="caption" color="textSecondary">
              {post.likeCount}
            </AppText>
          </Pressable>
        </View>
        <Pressable
          style={styles.action}
          accessibilityRole="button"
          accessibilityLabel={t('posts.comments')}
          disabled={full}
          onPress={open}
          hitSlop={10}
        >
          <Ionicons name="chatbubble-outline" size={21} color={colors.text} />
          <AppText variant="caption" color="textSecondary">
            {post.commentCount}
          </AppText>
        </Pressable>
        <Pressable
          style={styles.action}
          accessibilityRole="button"
          accessibilityLabel={t('posts.share')}
          onPress={() =>
            void Share.share({
              message: post.body ? post.body.slice(0, 500) : t('posts.shareEmpty'),
            })
          }
          hitSlop={10}
        >
          <Ionicons name="paper-plane-outline" size={21} color={colors.text} />
        </Pressable>
        {post.isGlobal ? (
          <Ionicons
            name="globe-outline"
            size={18}
            color={colors.textSecondary}
            style={styles.globe}
            accessibilityLabel={t('posts.global')}
          />
        ) : null}
      </View>

      <ReportSheet
        visible={reporting}
        target={{ postId: post.id }}
        onClose={() => setReporting(false)}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  author: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  badge: { paddingHorizontal: 8, paddingVertical: 2 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 28, minHeight: 32 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  globe: { marginStart: 'auto' },
});
