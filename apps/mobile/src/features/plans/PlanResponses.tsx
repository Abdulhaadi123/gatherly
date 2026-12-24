import Ionicons from '@expo/vector-icons/Ionicons';
import { type ComponentRef, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, type TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { CommentBox } from '@/features/comments/CommentBox';
import { CommentThread } from '@/features/comments/CommentThread';
import { type Comment, reportComment, useComments } from '@/features/comments/queries';
import { ReportSheet } from '@/features/reports/ReportSheet';
import { flattenPages } from '@/lib/paging';
import { useTheme } from '@/theme/theme';
import type { PlanDetail } from './queries';

/** Questions about a plan and their answers, which can be folded away. */
export function PlanResponses({ plan }: { plan: PlanDetail }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [open, setOpen] = useState(true);
  const [replyTo, setReplyTo] = useState<Comment | null>(null);
  const [reporting, setReporting] = useState<string | null>(null);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const target = { planId: plan.id };
  const comments = useComments(target, open);
  const items = flattenPages(comments.data);
  const over = plan.status !== 'ACTIVE';
  const mine = plan.myStatus === 'author';

  return (
    <>
      {plan.isOpen && !mine ? (
        <View style={styles.line}>
          <Ionicons name="chatbubble-outline" size={18} color={colors.textSecondary} />
          <AppText style={styles.flex}>{t('plans.askHint')}</AppText>
        </View>
      ) : null}
      <Button
        variant="tonal"
        icon="chatbubble-outline"
        label={
          open
            ? t('plans.hideResponses')
            : plan.commentCount > 0
              ? t('plans.showComments', { count: plan.commentCount })
              : t('plans.showResponses')
        }
        onPress={() => setOpen((on) => !on)}
      />
      {open ? (
        <View style={[styles.comments, { borderTopColor: colors.border }]}>
          <AppText variant="heading">{t('posts.comments')}</AppText>
          {comments.isPending ? <ActivityIndicator color={colors.primary} /> : null}
          {comments.isSuccess && items.length === 0 ? (
            <AppText color="textSecondary">{t('plans.noComments')}</AppText>
          ) : null}
          {comments.isError ? (
            <Button
              compact
              variant="secondary"
              label={t('common.retry')}
              onPress={() => void comments.refetch()}
            />
          ) : null}
          {items.map((comment) => (
            <CommentThread
              key={comment.id}
              target={target}
              comment={comment}
              onReply={(answered) => {
                setReplyTo(answered);
                input.current?.focus();
              }}
              onReport={setReporting}
            />
          ))}
          {comments.hasNextPage ? (
            <Button
              compact
              variant="secondary"
              label={t('plans.moreComments')}
              loading={comments.isFetchingNextPage}
              onPress={() => void comments.fetchNextPage()}
            />
          ) : null}
          {over ? null : (
            <CommentBox
              inline
              target={target}
              replyTo={replyTo}
              onDone={() => setReplyTo(null)}
              inputRef={input}
              placeholder={t(mine ? 'plans.answerPlaceholder' : 'plans.commentPlaceholder')}
            />
          )}
        </View>
      ) : null}
      <ReportSheet
        visible={reporting !== null}
        send={(reason) => reportComment(target, reporting!, reason)}
        onClose={() => setReporting(null)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  comments: { borderTopWidth: 1, paddingTop: 12, gap: 12 },
});
