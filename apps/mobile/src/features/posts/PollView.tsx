import { Ionicons } from '@expo/vector-icons';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { errorKey } from '@/features/auth/errors';
import { useTheme } from '@/theme/theme';
import { nextVote, share } from './logic';
import { type Post, useVote } from './queries';

/** The poll under a post. Results appear once the person has voted (the author always sees them). */
export function PollView({ post }: { post: Post }) {
  const { colors, radius, layout } = useTheme();
  const { t } = useTranslation();
  const vote = useVote(post.id);
  const poll = post.poll;
  if (!poll) return null;

  const showResults = post.isMine || poll.options.some((o) => o.votedByMe);

  return (
    <View style={styles.wrap}>
      {poll.options.map((option) => {
        const percent = share(option.voteCount, poll.totalVotes);
        return (
          <Pressable
            key={option.id}
            accessibilityRole={poll.allowMultiple ? 'checkbox' : 'radio'}
            accessibilityState={{ checked: option.votedByMe, disabled: vote.isPending }}
            accessibilityLabel={option.text}
            disabled={vote.isPending}
            onPress={() =>
              vote.mutate(nextVote(poll, option.id), {
                onError: (e) => Alert.alert(t(errorKey(e))),
              })
            }
            style={[
              styles.option,
              {
                minHeight: layout.minTouchTarget,
                borderRadius: radius.md,
                borderColor: option.votedByMe ? colors.primary : colors.border,
                backgroundColor: colors.surface,
              },
            ]}
          >
            {showResults ? (
              <View
                style={[styles.bar, { width: `${percent}%`, backgroundColor: colors.primarySoft }]}
              />
            ) : null}
            <AppText variant={option.votedByMe ? 'bodyStrong' : 'body'} style={styles.text}>
              {option.text}
            </AppText>
            {option.votedByMe ? (
              <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
            ) : null}
            {showResults ? (
              <AppText variant="caption" color="textSecondary">
                {t('posts.poll.percent', { percent })}
              </AppText>
            ) : null}
          </Pressable>
        );
      })}
      <AppText variant="caption" color="textSecondary">
        {t('posts.poll.votes', { count: poll.totalVotes })}
        {poll.allowMultiple ? ` · ${t('posts.poll.multiple')}` : ''}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    overflow: 'hidden',
  },
  bar: { position: 'absolute', top: 0, bottom: 0, start: 0 },
  text: { flex: 1 },
});
