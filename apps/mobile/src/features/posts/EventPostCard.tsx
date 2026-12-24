import { type Href, router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { ZoomableImage } from '@/components/ui/ZoomableImage';
import { FeedClip } from './FeedClip';
import { AuthorAvatar, useAge } from './parts';
import { PostActions } from './PostActions';
import type { Post } from './queries';

/** A picture or clip shared from an event, in a list: who, from which event, and the thing itself. */
export function EventPostCard({ post, event }: { post: Post; event: NonNullable<Post['event']> }) {
  const { t } = useTranslation();
  const age = useAge(true);
  const { author } = post;

  return (
    <Card elevated style={styles.card}>
      <Pressable
        style={styles.author}
        disabled={!author}
        accessibilityRole="button"
        accessibilityLabel={author?.displayName}
        onPress={() =>
          author && router.push({ pathname: '/users/[id]', params: { id: author.id } })
        }
      >
        <AuthorAvatar author={author} />
        <View style={styles.flex}>
          <AppText variant="bodyStrong" numberOfLines={1}>
            {author?.displayName ?? t('posts.anonymousAuthor')}
          </AppText>
          <AppText color="textSecondary" numberOfLines={1}>
            <AppText variant="bodyStrong" color="primary">
              {t(post.videoUrl ? 'posts.sharedClip' : 'posts.sharedPhoto')}
            </AppText>
            {` · ${age(post.createdAt)}`}
          </AppText>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="link"
        onPress={() => router.push(`/events/${event.id}` as Href)}
        hitSlop={6}
      >
        <AppText color="primary" numberOfLines={2} style={styles.event}>
          {event.title}
        </AppText>
      </Pressable>
      {post.videoUrl ? (
        <FeedClip postId={post.id} uri={post.videoUrl} poster={post.imageUrls[0]} />
      ) : (
        post.imageUrls.map((uri) => <ZoomableImage key={uri} uri={uri} />)
      )}
      <PostActions post={post} full={false} shareable={false} />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  flex: { flex: 1 },
  author: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  event: { fontSize: 16 },
});
