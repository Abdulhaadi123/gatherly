import { router } from 'expo-router';
import { type ComponentRef, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { errorKey } from '@/features/auth/errors';
import { CommentBox } from '@/features/comments/CommentBox';
import { CommentThread } from '@/features/comments/CommentThread';
import { type Comment, reportComment, useComments } from '@/features/comments/queries';
import { ReportSheet } from '@/features/reports/ReportSheet';
import { flattenPages } from '@/lib/paging';
import { useTheme } from '@/theme/theme';
import { PostCard } from './PostCard';
import { usePost } from './queries';

/** A post with its comments and the box to add one. */
export function PostDetail({ postId }: { postId: string }) {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const post = usePost(postId);
  const target = { postId };
  const comments = useComments(target);
  const [reporting, setReporting] = useState<string | null>(null);
  const [isAnonymous, setAnonymous] = useState(false);
  const [replyTo, setReplyTo] = useState<Comment | null>(null);
  const input = useRef<ComponentRef<typeof TextInput>>(null);

  function reply(comment: Comment) {
    setReplyTo(comment);
    input.current?.focus();
  }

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
            <View style={styles.heading}>
              <AppText variant="heading" style={styles.flex}>
                {t('posts.comments')}
              </AppText>
              <AppText variant="caption" color="textSecondary">
                {t('posts.anonymousAuthor')}
              </AppText>
              <Switch
                value={isAnonymous}
                onValueChange={setAnonymous}
                accessibilityLabel={t('posts.commentAnonymously')}
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor="#FFFFFF"
              />
            </View>
          </View>
        }
        onEndReached={() =>
          comments.hasNextPage && !comments.isFetchingNextPage && void comments.fetchNextPage()
        }
        onEndReachedThreshold={0.4}
        renderItem={({ item }) => (
          <CommentThread target={target} comment={item} onReply={reply} onReport={setReporting} />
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
      <CommentBox
        target={target}
        isAnonymous={isAnonymous}
        replyTo={replyTo}
        onDone={() => setReplyTo(null)}
        inputRef={input}
      />
      <ReportSheet
        visible={reporting !== null}
        send={(reason) => reportComment(target, reporting!, reason)}
        onClose={() => setReporting(null)}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  header: { gap: 16, paddingBottom: 6 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
});
