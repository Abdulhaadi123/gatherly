import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useTheme } from '@/theme/theme';
import { DeletePost } from './DeletePost';
import { openPost } from './PostActions';
import type { Post } from './queries';

/** One of my posts under "My content": what it said, how it is doing and a way to take it back. */
export function MyPostCard({ post }: { post: Post }) {
  const { colors, radius } = useTheme();
  const { t, i18n } = useTranslation();
  const [deleting, setDeleting] = useState(false);
  const chip = { backgroundColor: colors.surfaceMuted, borderRadius: radius.pill };
  const kind = post.poll
    ? 'poll'
    : post.videoUrl
      ? 'video'
      : post.imageUrls[0]
        ? 'picture'
        : 'post';

  return (
    <Card style={styles.card}>
      {deleting ? <DeletePost post={post} onClose={() => setDeleting(false)} /> : null}
      <Pressable accessibilityRole="button" onPress={() => openPost(post.id)} style={styles.words}>
        <View
          style={[styles.chip, { backgroundColor: colors.primarySoft, borderRadius: radius.pill }]}
        >
          <AppText variant="label" color="primary">
            {t(`myContent.kind.${kind}`)}
          </AppText>
        </View>
        <AppText variant="heading" numberOfLines={4}>
          {post.body || t(`myContent.kind.${kind}`)}
        </AppText>
        <AppText color="textSecondary">
          {post.circle?.name ?? post.event?.title ?? t('myContent.onTheFeed')}
        </AppText>
      </Pressable>
      <View style={styles.facts}>
        <View style={[styles.chip, chip]}>
          <AppText variant="small" color="textSecondary">
            {t('posts.likeCount', { count: post.likeCount })}
          </AppText>
        </View>
        <View style={[styles.chip, chip]}>
          <AppText variant="small" color="textSecondary">
            {t('posts.commentCount', { count: post.commentCount })}
          </AppText>
        </View>
        <AppText variant="caption" color="textSecondary">
          {new Date(post.createdAt).toLocaleDateString(i18n.language, { dateStyle: 'medium' })}
        </AppText>
      </View>
      <Button
        compact
        variant="dangerSoft"
        label={t('common.delete')}
        onPress={() => setDeleting(true)}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  words: { gap: 6 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  chip: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4 },
});
