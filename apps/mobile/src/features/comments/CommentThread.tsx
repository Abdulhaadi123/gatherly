import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { LinkedText } from '@/components/LinkedText';
import { AppText } from '@/components/ui/AppText';
import { ZoomableImage } from '@/components/ui/ZoomableImage';
import { flattenPages } from '@/lib/paging';
import { sayError } from '@/lib/say';
import { useTheme } from '@/theme/theme';
import { AuthorAvatar, useAge } from '@/features/posts/parts';
import {
  type Comment,
  type CommentTarget,
  useDeleteComment,
  useLikeComment,
  useReplies,
} from './queries';

interface Actions {
  target: CommentTarget;
  onReply: (comment: Comment) => void;
  onReport: (commentId: string) => void;
}

/** A comment and, on request, the replies under it. */
export function CommentThread({ comment, ...actions }: Actions & { comment: Comment }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const replies = useReplies(actions.target, comment.id, open);
  const items = open ? flattenPages(replies.data) : [];
  // Answering opens the thread, so the reply is in view once it is sent.
  const rowActions: Actions = {
    ...actions,
    onReply: (answered) => {
      setOpen(true);
      actions.onReply(answered);
    },
  };

  return (
    <View style={[styles.thread, { borderBottomColor: colors.border }]}>
      <CommentRow comment={comment} {...rowActions} />
      <View style={styles.replies}>
        {items.map((reply) => (
          <CommentRow key={reply.id} comment={reply} {...rowActions} small />
        ))}
        {open && replies.isFetching ? <ActivityIndicator color={colors.primary} /> : null}
        {open && replies.hasNextPage ? (
          <Toggle label={t('posts.moreReplies')} onPress={() => void replies.fetchNextPage()} />
        ) : null}
        {comment.replyCount > 0 ? (
          <Toggle
            label={
              open ? t('posts.hideReplies') : t('posts.viewReplies', { count: comment.replyCount })
            }
            onPress={() => setOpen((shown) => !shown)}
          />
        ) : null}
      </View>
    </View>
  );
}

function Toggle({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.toggle} hitSlop={6}>
      <AppText variant="caption" color="primary">
        {label}
      </AppText>
    </Pressable>
  );
}

function CommentRow({
  target,
  comment,
  onReply,
  onReport,
  small = false,
}: Actions & { comment: Comment; small?: boolean }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const age = useAge();
  const like = useLikeComment(target);
  const remove = useDeleteComment(target);

  function menu() {
    Alert.alert(t('common.options'), undefined, [
      { text: t('common.cancel'), style: 'cancel' },
      comment.isMine
        ? {
            text: t('posts.deleteComment'),
            style: 'destructive',
            onPress: () => remove.mutate(comment.id, { onError: sayError }),
          }
        : { text: t('posts.report'), style: 'destructive', onPress: () => onReport(comment.id) },
    ]);
  }

  return (
    <View style={styles.row}>
      <AuthorAvatar author={comment.author} size={small ? 30 : 38} />
      <View style={styles.body}>
        <AppText variant="bodyStrong" numberOfLines={1}>
          {comment.author?.displayName ?? t('posts.anonymousAuthor')}
        </AppText>
        {comment.isMine && comment.isAnonymous ? (
          <AppText variant="caption" color="textSecondary">
            {t('posts.onlyYouSeeNameComment')}
          </AppText>
        ) : null}
        {comment.body ? <LinkedText>{comment.body}</LinkedText> : null}
        {comment.imageUrl ? <ZoomableImage uri={comment.imageUrl} aspectRatio={4 / 3} /> : null}
        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(comment.likedByMe ? 'posts.unlike' : 'posts.like')}
            accessibilityState={{ selected: comment.likedByMe, busy: like.isPending }}
            disabled={like.isPending}
            onPress={() => like.mutate(comment, { onError: sayError })}
            hitSlop={10}
            style={styles.like}
          >
            <Ionicons
              name={comment.likedByMe ? 'heart' : 'heart-outline'}
              size={15}
              color={comment.likedByMe ? colors.danger : colors.textSecondary}
            />
            <AppText variant="caption" color={comment.likedByMe ? 'danger' : 'textSecondary'}>
              {comment.likeCount > 0 ? comment.likeCount : t('posts.like')}
            </AppText>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => onReply(comment)} hitSlop={10}>
            <AppText variant="caption" color="textSecondary">
              {t('posts.reply')}
            </AppText>
          </Pressable>
          <AppText variant="caption" color="textSecondary">
            {age(comment.createdAt)}
          </AppText>
        </View>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('common.options')}
        onPress={menu}
        hitSlop={10}
      >
        <Ionicons name="ellipsis-horizontal" size={18} color={colors.textSecondary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  thread: { paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, gap: 10 },
  replies: { marginStart: 48, gap: 12 },
  toggle: { alignSelf: 'flex-start' },
  row: { flexDirection: 'row', gap: 10 },
  body: { flex: 1, gap: 4 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 2 },
  like: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
