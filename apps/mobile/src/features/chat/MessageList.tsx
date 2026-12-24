import { useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { ListStatus } from '@/components/ListStatus';
import { flattenPages } from '@/lib/paging';
import { useTheme } from '@/theme/theme';
import { dayLabel, type Reaction, sameBlock, startsDay } from './logic';
import { MessageActions } from './MessageActions';
import { MessageBubble } from './MessageBubble';
import { type ChatDetail, type Message, useMessages, useReact, useVoteInChat } from './queries';

interface MessageListProps {
  chat: ChatDetail;
  myId: string | undefined;
  /** The chat as it was at a message that was looked for. */
  until: string | undefined;
  onReply: (message: Message) => void;
}

/** The messages of a chat, newest at the bottom; older ones load as the person scrolls up. */
export function MessageList({ chat, myId, until, onReply }: MessageListProps) {
  const { colors, layout } = useTheme();
  const { t, i18n } = useTranslation();
  const chatId = chat.conversationId;
  const messages = useMessages(chatId, until);
  const react = useReact(chatId);
  const vote = useVoteInChat(chatId);
  const [picked, setPicked] = useState<Message | null>(null);
  const items = flattenPages(messages.data);
  const direct = chat.kind === 'direct';
  const rival = direct ? { name: chat.title, photo: chat.imageUrl } : null;
  const lastSeenMine =
    direct && chat.seenMessageId
      ? items.find((m) => m.isMine && m.id <= chat.seenMessageId!)?.id
      : undefined;

  return (
    <>
      <FlatList
        data={items}
        inverted={items.length > 0}
        keyExtractor={(m) => m.id}
        contentContainerStyle={[
          { paddingHorizontal: layout.screenPadding, paddingVertical: 10 },
          items.length === 0 && styles.empty,
        ]}
        keyboardShouldPersistTaps="handled"
        // Somebody reading older messages stays where they are when new ones come in.
        maintainVisibleContentPosition={{ minIndexForVisible: 0, autoscrollToTopThreshold: 80 }}
        onEndReached={() =>
          messages.hasNextPage && !messages.isFetchingNextPage && void messages.fetchNextPage()
        }
        onEndReachedThreshold={0.4}
        renderItem={({ item, index }) => {
          const older = items[index + 1];
          const day = dayLabel(item.createdAt);
          return (
            <View>
              {startsDay(item, older) ? (
                <AppText variant="label" color="textSecondary" align="center" style={styles.day}>
                  {day === 'date'
                    ? new Date(item.createdAt).toLocaleDateString(i18n.language, {
                        day: 'numeric',
                        month: 'long',
                      })
                    : t(`chat.day.${day}`)}
                </AppText>
              ) : null}
              <MessageBubble
                message={item}
                named={!direct}
                rival={rival}
                myId={myId}
                first={!sameBlock(item, older)}
                seen={item.id === lastSeenMine}
                found={item.id === until}
                onLongPress={() => item.kind !== 'SYSTEM' && !item.deleted && setPicked(item)}
                onReact={(emoji, on) =>
                  react.mutate({ messageId: item.id, emoji: emoji as Reaction, on })
                }
                onVote={(optionIds) => vote.mutate({ messageId: item.id, optionIds })}
              />
            </View>
          );
        }}
        ListEmptyComponent={
          messages.isSuccess ? (
            <EmptyChat direct={direct} />
          ) : (
            <ListStatus query={messages} emptyText="" />
          )
        }
        ListFooterComponent={
          messages.isFetchingNextPage ? (
            <ActivityIndicator color={colors.primary} style={styles.more} />
          ) : undefined
        }
      />
      {picked ? (
        <MessageActions
          chat={chat}
          message={picked}
          onReply={() => onReply(picked)}
          onClose={() => setPicked(null)}
        />
      ) : null}
    </>
  );
}

function EmptyChat({ direct }: { direct: boolean }) {
  const { t } = useTranslation();
  return (
    <ListStatus
      query={{ isPending: false, isError: false, error: null, refetch: () => undefined }}
      emptyIcon="chatbubbles-outline"
      emptyTitle={t('chat.quiet.title')}
      emptyText={t(direct ? 'chat.sayHello' : 'chat.quiet.body')}
    />
  );
}

/** Shown instead of the box to write in while an old part of the chat is open. */
export function BackToNewest({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  return (
    <Button variant="tonal" icon="arrow-down" label={t('chat.find.newest')} onPress={onPress} />
  );
}

const styles = StyleSheet.create({
  empty: { flexGrow: 1, justifyContent: 'center' },
  day: { paddingVertical: 10 },
  more: { margin: 16 },
});
