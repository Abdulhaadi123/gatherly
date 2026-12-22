import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { ZoomableImage } from '@/components/ui/ZoomableImage';
import { nextVote, share } from '@/features/posts/logic';
import { useTheme } from '@/theme/theme';
import type { Message } from './queries';
import { VoiceNote } from './VoiceNote';

interface BubbleProps {
  message: Message;
  /** A direct chat needs no names; bigger chats show who spoke. */
  named: boolean;
  /** First message of a block from one person. */
  first: boolean;
  seen: boolean;
  onLongPress: () => void;
  onReact: (emoji: string, on: boolean) => void;
  onVote: (optionIds: string[]) => void;
}

/** One message: a line written by the app, or a bubble with its words, media, poll and reactions. */
export function MessageBubble({
  message,
  named,
  first,
  seen,
  onLongPress,
  onReact,
  onVote,
}: BubbleProps) {
  const { colors, radius } = useTheme();
  const { t, i18n } = useTranslation();

  if (message.kind === 'SYSTEM' && message.system) {
    return (
      <AppText variant="caption" color="textSecondary" align="center" style={styles.system}>
        {t(`chat.system.${message.system.event}`, {
          actor: message.system.actorName ?? t('chat.someone'),
          target: message.system.targetName ?? t('chat.someone'),
        })}
      </AppText>
    );
  }

  const mine = message.isMine;
  const time = new Date(message.createdAt).toLocaleTimeString(i18n.language, {
    hour: 'numeric',
    minute: '2-digit',
  });
  const ink = mine ? { color: colors.textOnPrimary } : null;
  const plain = !message.deleted && (message.kind === 'IMAGE' || message.kind === 'POLL');

  return (
    <View style={[styles.line, mine ? styles.mine : styles.theirs]}>
      {!mine && named ? (
        <View style={styles.face}>
          {first ? (
            <Avatar
              uri={message.sender?.photoUrl}
              name={message.sender?.displayName ?? '?'}
              size={30}
            />
          ) : null}
        </View>
      ) : null}
      <View style={[styles.column, mine ? styles.endAligned : null]}>
        {!mine && named && first ? (
          <View style={styles.who}>
            <AppText variant="caption" color="textSecondary">
              {message.sender?.displayName}
            </AppText>
            {message.senderRole ? (
              <AppText
                variant="label"
                color="primary"
                style={[styles.role, { backgroundColor: colors.primarySoft }]}
              >
                {t(`chat.role.${message.senderRole}`)}
              </AppText>
            ) : null}
          </View>
        ) : null}
        <Pressable
          onLongPress={onLongPress}
          accessibilityHint={t('chat.holdForOptions')}
          style={[
            styles.bubble,
            {
              borderRadius: radius.lg,
              backgroundColor: mine && !plain ? colors.primary : colors.surface,
              borderColor: mine && !plain ? colors.primary : colors.border,
            },
          ]}
        >
          {message.replyTo ? (
            <View style={[styles.quote, { borderStartColor: mine ? '#FFFFFF' : colors.primary }]}>
              <AppText variant="caption" style={ink} numberOfLines={1}>
                {message.replyTo.senderName}
              </AppText>
              <AppText variant="caption" style={ink} numberOfLines={2}>
                {message.replyTo.text || t('chat.preview.media')}
              </AppText>
            </View>
          ) : null}
          {message.deleted ? (
            <AppText color={mine ? 'textOnPrimary' : 'textSecondary'} style={styles.removed}>
              {t('chat.removed')}
            </AppText>
          ) : null}
          {message.kind === 'IMAGE' && message.mediaUrl ? (
            <View style={styles.picture}>
              <ZoomableImage uri={message.mediaUrl} />
            </View>
          ) : null}
          {message.kind === 'VOICE' && message.mediaUrl ? (
            <View style={[styles.voice, { backgroundColor: colors.surface }]}>
              <VoiceNote url={message.mediaUrl} durationMs={message.durationMs ?? 0} />
            </View>
          ) : null}
          {message.body ? (
            <AppText style={plain ? null : ink} selectable>
              {message.body}
            </AppText>
          ) : null}
          {message.poll ? <ChatPoll message={message} onVote={onVote} /> : null}
          <AppText variant="caption" style={[styles.time, plain ? null : ink]}>
            {time}
          </AppText>
        </Pressable>
        {message.reactions.length > 0 ? (
          <View style={styles.reactions}>
            {message.reactions.map((r) => (
              <Pressable
                key={r.emoji}
                accessibilityRole="button"
                accessibilityState={{ selected: r.mine }}
                accessibilityLabel={`${r.emoji} ${r.count}`}
                onPress={() => onReact(r.emoji, !r.mine)}
                hitSlop={6}
                style={[
                  styles.reaction,
                  {
                    backgroundColor: r.mine ? colors.primarySoft : colors.surface,
                    borderColor: r.mine ? colors.primary : colors.border,
                  },
                ]}
              >
                <AppText variant="caption">
                  {r.emoji} {r.count}
                </AppText>
              </Pressable>
            ))}
          </View>
        ) : null}
        {seen ? (
          <AppText variant="caption" color="textSecondary">
            {t('chat.seen')}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}

function ChatPoll({
  message,
  onVote,
}: {
  message: Message;
  onVote: (optionIds: string[]) => void;
}) {
  const { colors, radius, layout } = useTheme();
  const { t } = useTranslation();
  const poll = message.poll!;
  const voted = poll.options.some((o) => o.votedByMe);

  return (
    <View style={styles.poll}>
      {poll.options.map((option) => (
        <Pressable
          key={option.id}
          accessibilityRole={poll.allowMultiple ? 'checkbox' : 'radio'}
          accessibilityState={{ checked: option.votedByMe }}
          accessibilityLabel={option.text}
          onPress={() => onVote(nextVote(poll, option.id))}
          style={[
            styles.option,
            {
              minHeight: layout.minTouchTarget,
              borderRadius: radius.md,
              borderColor: option.votedByMe ? colors.primary : colors.border,
            },
          ]}
        >
          {voted || message.isMine ? (
            <View
              style={[
                styles.bar,
                {
                  width: `${share(option.voteCount, poll.totalVotes)}%`,
                  backgroundColor: colors.primarySoft,
                },
              ]}
            />
          ) : null}
          <AppText style={styles.flex}>{option.text}</AppText>
          {option.votedByMe ? (
            <Ionicons name="checkmark-circle" size={18} color={colors.primary} />
          ) : null}
        </Pressable>
      ))}
      <AppText variant="caption" color="textSecondary">
        {t('chat.votes', { count: poll.totalVotes })}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  who: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  role: { paddingHorizontal: 8, borderRadius: 999, overflow: 'hidden' },
  system: { paddingVertical: 8, paddingHorizontal: 24 },
  line: { flexDirection: 'row', gap: 8, marginTop: 3 },
  mine: { justifyContent: 'flex-end' },
  theirs: { justifyContent: 'flex-start' },
  face: { width: 30, marginTop: 18 },
  column: { maxWidth: '82%', gap: 3, alignItems: 'flex-start' },
  endAligned: { alignItems: 'flex-end' },
  bubble: { paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, gap: 4 },
  quote: { borderStartWidth: 3, paddingStart: 8 },
  removed: { fontStyle: 'italic' },
  picture: { width: 220 },
  voice: { borderRadius: 14, padding: 8 },
  time: { alignSelf: 'flex-end', opacity: 0.75 },
  reactions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  reaction: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  poll: { gap: 8, minWidth: 220 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    paddingHorizontal: 12,
    overflow: 'hidden',
  },
  bar: { position: 'absolute', top: 0, bottom: 0, start: 0 },
  flex: { flex: 1 },
});
