import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  I18nManager,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { ZoomableImage } from '@/components/ui/ZoomableImage';
import { errorKey } from '@/features/auth/errors';
import { pickPhoto } from '@/features/profile/pick-photo';
import type { PickedFile } from '@/features/profile/upload';
import { flattenPages } from '@/lib/paging';
import { useTheme } from '@/theme/theme';
import { AuthorAvatar, useAge } from './parts';
import { PostCard } from './PostCard';
import { ReportSheet } from './ReportSheet';
import { type PostComment, useAddComment, useComments, useDeleteComment, usePost } from './queries';

/** A post with its comments and the box to add one. */
export function PostDetail({ postId }: { postId: string }) {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const post = usePost(postId);
  const comments = useComments(postId);
  const [reporting, setReporting] = useState<string | null>(null);

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)'));

  if (!post.data) {
    return (
      <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
        <ScreenHeader title={t('posts.title')} />
        {post.isError ? (
          <View style={styles.center}>
            <AppText align="center">{t(errorKey(post.error))}</AppText>
            <Button label={t('common.back')} variant="secondary" onPress={leave} />
          </View>
        ) : (
          <ActivityIndicator color={colors.primary} style={styles.center} />
        )}
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScreenHeader title={t('posts.title')} />
      <FlatList
        data={flattenPages(comments.data)}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ paddingHorizontal: layout.screenPadding, paddingBottom: 16 }}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={styles.header}>
            <PostCard post={post.data} full onDeleted={leave} />
            <AppText variant="heading">{t('posts.comments')}</AppText>
          </View>
        }
        onEndReached={() =>
          comments.hasNextPage && !comments.isFetchingNextPage && void comments.fetchNextPage()
        }
        onEndReachedThreshold={0.4}
        renderItem={({ item }) => (
          <CommentRow postId={postId} comment={item} onReport={() => setReporting(item.id)} />
        )}
        ListEmptyComponent={
          comments.isPending ? (
            <ActivityIndicator color={colors.primary} style={{ margin: 24 }} />
          ) : (
            <AppText color="textSecondary" align="center" style={{ marginTop: 24 }}>
              {t('posts.noComments')}
            </AppText>
          )
        }
      />
      <CommentBox postId={postId} />
      <ReportSheet
        visible={reporting !== null}
        target={{ postId, commentId: reporting ?? undefined }}
        onClose={() => setReporting(null)}
      />
    </KeyboardAvoidingView>
  );
}

function CommentRow({
  postId,
  comment,
  onReport,
}: {
  postId: string;
  comment: PostComment;
  onReport: () => void;
}) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const age = useAge();
  const remove = useDeleteComment(postId);

  function menu() {
    Alert.alert(t('posts.options'), undefined, [
      { text: t('common.cancel'), style: 'cancel' },
      comment.isMine
        ? {
            text: t('posts.deleteComment'),
            style: 'destructive',
            onPress: () =>
              remove.mutate(comment.id, { onError: (e) => Alert.alert(t(errorKey(e))) }),
          }
        : { text: t('posts.report'), style: 'destructive', onPress: onReport },
    ]);
  }

  return (
    <View style={[styles.comment, { borderBottomColor: colors.border }]}>
      <AuthorAvatar author={comment.author} size={38} />
      <View style={styles.commentBody}>
        <View style={styles.commentHead}>
          <AppText variant="bodyStrong" numberOfLines={1} style={styles.shrink}>
            {comment.author?.displayName ?? t('posts.anonymousAuthor')}
          </AppText>
          <AppText variant="caption" color="textSecondary">
            {age(comment.createdAt)}
          </AppText>
        </View>
        {comment.isMine && comment.isAnonymous ? (
          <AppText variant="caption" color="textSecondary">
            {t('posts.onlyYouSeeNameComment')}
          </AppText>
        ) : null}
        {comment.body ? <AppText>{comment.body}</AppText> : null}
        {comment.imageUrl ? <ZoomableImage uri={comment.imageUrl} /> : null}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('posts.options')}
        onPress={menu}
        hitSlop={10}
      >
        <Ionicons name="ellipsis-horizontal" size={20} color={colors.textSecondary} />
      </Pressable>
    </View>
  );
}

function CommentBox({ postId }: { postId: string }) {
  const { colors, radius, layout, fontFamily } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const add = useAddComment(postId);
  const [body, setBody] = useState('');
  const [isAnonymous, setAnonymous] = useState(false);
  const [image, setImage] = useState<(PickedFile & { sizeBytes: number }) | null>(null);
  const ready = (body.trim().length > 0 || image !== null) && !add.isPending;
  const size = layout.minTouchTarget;

  function send() {
    add.mutate(
      { body, isAnonymous, image },
      {
        onSuccess: () => {
          setBody('');
          setImage(null);
        },
        onError: (e) => Alert.alert(t(errorKey(e))),
      },
    );
  }

  async function choosePicture() {
    try {
      const file = await pickPhoto([4, 3]);
      if (file) setImage(file);
    } catch (e) {
      Alert.alert(t(errorKey(e)));
    }
  }

  return (
    <View
      style={[
        styles.box,
        {
          borderTopColor: colors.border,
          backgroundColor: colors.surface,
          paddingBottom: insets.bottom + 8,
        },
      ]}
    >
      <Pressable
        accessibilityRole="switch"
        accessibilityState={{ checked: isAnonymous }}
        accessibilityLabel={t('posts.commentAnonymously')}
        onPress={() => setAnonymous((v) => !v)}
        style={styles.anonymous}
      >
        <Ionicons
          name={isAnonymous ? 'checkbox' : 'square-outline'}
          size={20}
          color={isAnonymous ? colors.primary : colors.textSecondary}
        />
        <AppText variant="caption" color={isAnonymous ? 'primary' : 'textSecondary'}>
          {t('posts.commentAnonymously')}
        </AppText>
      </Pressable>
      {image ? (
        <View style={styles.attached}>
          <Image
            source={{ uri: image.uri }}
            style={[styles.thumb, { borderRadius: radius.sm }]}
            contentFit="cover"
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('posts.compose.removePicture')}
            onPress={() => setImage(null)}
            hitSlop={10}
          >
            <Ionicons name="close-circle" size={24} color={colors.textSecondary} />
          </Pressable>
        </View>
      ) : null}
      <View style={styles.inputRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('posts.compose.addPicture')}
          onPress={() => void choosePicture()}
          style={[styles.icon, { width: size, height: size }]}
        >
          <Ionicons name="image-outline" size={24} color={colors.text} />
        </Pressable>
        <TextInput
          value={body}
          onChangeText={setBody}
          multiline
          maxLength={2000}
          placeholder={t('posts.commentPlaceholder')}
          placeholderTextColor={colors.textSecondary}
          accessibilityLabel={t('posts.commentPlaceholder')}
          style={[
            styles.input,
            {
              color: colors.text,
              fontFamily: fontFamily.regular,
              backgroundColor: colors.background,
              borderRadius: radius.lg,
              textAlign: I18nManager.isRTL ? 'right' : 'left',
            },
          ]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('posts.sendComment')}
          accessibilityState={{ disabled: !ready, busy: add.isPending }}
          disabled={!ready}
          onPress={send}
          style={[
            styles.icon,
            {
              width: size,
              height: size,
              borderRadius: size / 2,
              backgroundColor: colors.primary,
              opacity: ready ? 1 : 0.45,
            },
          ]}
        >
          {add.isPending ? (
            <ActivityIndicator color={colors.textOnPrimary} />
          ) : (
            <Ionicons name="arrow-up" size={22} color={colors.textOnPrimary} />
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  shrink: { flexShrink: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  header: { gap: 16, paddingBottom: 6 },
  comment: {
    flexDirection: 'row',
    gap: 10,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  commentBody: { flex: 1, gap: 4 },
  commentHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  box: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12, paddingTop: 6, gap: 6 },
  anonymous: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32 },
  attached: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  thumb: { width: 64, height: 48 },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  icon: { alignItems: 'center', justifyContent: 'center' },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
  },
});
