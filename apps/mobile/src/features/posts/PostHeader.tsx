import { Image } from 'expo-image';
import { type Href, router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { mediaSource } from '@/lib/media';
import { useTheme } from '@/theme/theme';
import { AuthorAvatar } from './parts';
import type { Post } from './queries';

interface PostHeaderProps {
  post: Post;
  /** When, and in which other city. */
  where: string;
  /** Leaves the circle out: this is its own page. */
  inCircle: boolean;
}

/** Who wrote a post. One from a circle names the circle first and its author under it. */
export function PostHeader({ post, where, inCircle }: PostHeaderProps) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  const { author, circle } = post;
  const name = author?.displayName ?? t('posts.anonymousAuthor');
  const openAuthor = () =>
    author && router.push({ pathname: '/users/[id]', params: { id: author.id } });
  const note = post.isMine && post.isAnonymous ? ` · ${t('posts.onlyYouSeeName')}` : '';

  if (circle && !inCircle)
    return (
      <View style={styles.row}>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={circle.name}
          onPress={() => router.push(`/circles/${circle.id}` as Href)}
        >
          <Image
            source={mediaSource(circle.coverUrl)}
            style={[
              styles.cover,
              { borderRadius: radius.sm, backgroundColor: colors.surfaceMuted },
            ]}
            contentFit="cover"
            recyclingKey={circle.id}
          />
        </Pressable>
        <View style={styles.flex}>
          <Pressable
            accessibilityRole="link"
            onPress={() => router.push(`/circles/${circle.id}` as Href)}
          >
            <AppText variant="bodyStrong" numberOfLines={1}>
              {circle.name}
            </AppText>
          </Pressable>
          <Pressable
            style={styles.author}
            disabled={!author}
            accessibilityRole="button"
            accessibilityLabel={name}
            onPress={openAuthor}
            hitSlop={8}
          >
            <AuthorAvatar author={author} size={18} />
            <AppText
              variant="caption"
              color="textSecondary"
              numberOfLines={1}
              style={styles.shrink}
            >
              {`${name} · ${where}${note}`}
            </AppText>
          </Pressable>
        </View>
      </View>
    );

  return (
    <Pressable
      style={styles.row}
      disabled={!author}
      accessibilityRole="button"
      accessibilityLabel={name}
      onPress={openAuthor}
    >
      <AuthorAvatar author={author} />
      <View style={styles.flex}>
        <View style={styles.name}>
          <AppText variant="bodyStrong" numberOfLines={1} style={styles.shrink}>
            {name}
          </AppText>
          {author?.isNew && !post.isAnonymous ? (
            <View
              style={[
                styles.badge,
                { backgroundColor: colors.primarySoft, borderRadius: radius.pill },
              ]}
            >
              <AppText variant="caption" color="primary" style={styles.badgeText}>
                {t('posts.newHere')}
              </AppText>
            </View>
          ) : null}
        </View>
        <AppText variant="caption" color="textSecondary" numberOfLines={1}>
          {where + note}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  row: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  cover: { width: 42, height: 42 },
  author: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  badge: { paddingHorizontal: 7, paddingVertical: 1 },
  badgeText: { fontSize: 11, lineHeight: 16 },
});
