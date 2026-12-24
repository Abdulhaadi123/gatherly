import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LinkedText } from '@/components/LinkedText';
import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { ZoomableImage } from '@/components/ui/ZoomableImage';
import { useMe } from '@/features/profile/queries';
import { cityName } from '@/lib/city';
import { useTheme } from '@/theme/theme';
import { EventPostCard } from './EventPostCard';
import { LinkCard } from './LinkCard';
import { useAge } from './parts';
import { openPost, PostActions } from './PostActions';
import { PostHeader } from './PostHeader';
import { PostHistory } from './PostHistory';
import { PostMenu } from './PostMenu';
import { PostVideo } from './PostVideo';
import { PollView } from './PollView';
import type { Post } from './queries';

interface PostCardProps {
  post: Post;
  /** On the post's own page: the whole text, and the card does not open anything. */
  full?: boolean;
  /** In the circle's own list, where its name would say nothing. */
  inCircle?: boolean;
  onDeleted?: () => void;
}

/** One post in a list or on its own page. What was shared from an event looks different in a list. */
export function PostCard({ post, full = false, inCircle = false, onDeleted }: PostCardProps) {
  if (post.event && !full) return <EventPostCard post={post} event={post.event} />;
  return <FullCard post={post} full={full} inCircle={inCircle} onDeleted={onDeleted} />;
}

/** Who wrote it, what they wrote, and like / comment / share. */
function FullCard({
  post,
  full,
  inCircle,
  onDeleted,
}: Required<Omit<PostCardProps, 'onDeleted'>> & Pick<PostCardProps, 'onDeleted'>) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  // Beside a circle's name there is room for the short form only.
  const age = useAge(post.circle !== null && !inCircle);
  const myCity = useMe().data?.city?.id;
  const [open, setOpen] = useState<'menu' | 'history' | null>(null);
  const close = () => setOpen(null);

  // In a list of my own city the city says nothing; elsewhere it does.
  const city = post.city && (full || post.city.id !== myCity) ? cityName(post.city) : null;
  const where = [age(post.createdAt), city].filter(Boolean).join(' · ');

  return (
    <Card elevated style={styles.card}>
      {open === 'menu' ? <PostMenu post={post} onDeleted={onDeleted} onClose={close} /> : null}
      {open === 'history' ? <PostHistory postId={post.id} onClose={close} /> : null}
      {post.isPinned ? (
        <View
          style={[
            styles.pinned,
            { backgroundColor: colors.primarySoft, borderRadius: radius.pill },
          ]}
        >
          <Ionicons name="pin-outline" size={14} color={colors.primary} />
          <AppText variant="bodyStrong" color="primary" style={styles.pinnedText}>
            {t('posts.pinned')}
          </AppText>
        </View>
      ) : null}
      <View style={styles.header}>
        <PostHeader post={post} where={where} inCircle={inCircle} />
        {post.isEdited ? (
          <Pressable
            accessibilityRole="button"
            accessibilityHint={t('posts.history.title')}
            onPress={() => setOpen('history')}
            hitSlop={10}
          >
            <AppText variant="small" color="primary">
              {t('posts.edited')}
            </AppText>
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('posts.options')}
          onPress={() => setOpen('menu')}
          hitSlop={6}
          style={[styles.more, { borderColor: colors.border }]}
        >
          <Ionicons name="ellipsis-horizontal" size={20} color={colors.text} />
        </Pressable>
      </View>

      {post.body ? (
        <Pressable disabled={full} onPress={() => openPost(post.id)}>
          <LinkedText numberOfLines={full ? undefined : 8} style={styles.body}>
            {post.body}
          </LinkedText>
        </Pressable>
      ) : null}
      {post.isLeft && !post.body && !post.poll ? (
        <AppText color="textSecondary">{t('posts.nothingLeft')}</AppText>
      ) : null}
      {post.linkPreview ? <LinkCard link={post.linkPreview} /> : null}
      {post.videoUrl ? (
        <PostVideo uri={post.videoUrl} poster={post.imageUrls[0]} />
      ) : (
        post.imageUrls.map((uri) => <ZoomableImage key={uri} uri={uri} />)
      )}
      <PollView post={post} />

      <PostActions post={post} full={full} shareable={full || !post.circle} />
    </Card>
  );
}

const styles = StyleSheet.create({
  body: { fontSize: 16, lineHeight: 24 },
  card: { gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pinned: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  pinnedText: { fontSize: 13, lineHeight: 18, textTransform: 'uppercase' },
  more: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
