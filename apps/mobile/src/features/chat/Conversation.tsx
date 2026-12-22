import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { type Href, router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { ChoiceSheet } from '@/components/ui/ChoiceSheet';
import { Notice } from '@/components/ui/Notice';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { errorKey } from '@/features/auth/errors';
import { REPORT_REASONS, type ReportReason } from '@/features/friends/queries';
import { flattenPages } from '@/lib/paging';
import { prefs, usePrefs } from '@/lib/prefs';
import { useTheme } from '@/theme/theme';
import { Composer } from './Composer';
import { live, useLive, useTyping } from './live';
import { chatSource, dayLabel, REACTIONS, sameBlock, startsDay } from './logic';
import { MessageBubble } from './MessageBubble';
import {
  type Message,
  reportMessage,
  useCatchUp,
  useChat,
  useDeleteMessage,
  useMarkRead,
  useMessages,
  useReact,
  useRefreshMessage,
  useVoteInChat,
} from './queries';

/** One chat: its messages, newest at the bottom, and the box to write in. */
export function Conversation({ chatId }: { chatId: string }) {
  const { colors, layout, radius } = useTheme();
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const client = useQueryClient();
  const chat = useChat(chatId);
  const messages = useMessages(chatId);
  const catchUp = useCatchUp(chatId);
  const refresh = useRefreshMessage(chatId);
  const react = useReact(chatId);
  const vote = useVoteInChat(chatId);
  const remove = useDeleteMessage(chatId);
  const markRead = useMarkRead(chatId);
  const [typing, noteTyping] = useTyping(chatId);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [picked, setPicked] = useState<Message | null>(null);
  const [reporting, setReporting] = useState<string | null>(null);
  const [seenId, setSeenId] = useState<string | null>(null);
  const { topicNotes } = usePrefs();
  const items = flattenPages(messages.data);
  const newest = items[0];
  const { mutate: read } = markRead;
  const fail = (e: unknown) => Alert.alert(t(errorKey(e)));

  useEffect(() => live.enter(chatId), [chatId]);
  useLive((event) => {
    if (event.type === 'resync') return void catchUp().catch(() => undefined);
    if (event.conversationId !== chatId) return;
    noteTyping(event);
    if (event.type === 'message') void catchUp().catch(() => undefined);
    if (event.type === 'changed') void refresh(event.messageId).catch(() => undefined);
    if (event.type === 'read') setSeenId(event.messageId);
  });

  // Whatever is on screen has been seen.
  useEffect(() => {
    if (newest) read(newest.id);
  }, [newest, read]);

  // Messages may have arrived while this screen was not listening.
  useEffect(() => {
    void client.invalidateQueries({ queryKey: ['chats', 'messages', chatId] });
  }, [client, chatId]);

  const detail = chat.data;
  const root = [styles.root, { backgroundColor: colors.background, paddingTop: insets.top }];
  if (!detail) {
    return (
      <View style={root}>
        <ScreenHeader title={t('tabs.chat')} />
        {chat.isError ? (
          <Notice tone="error" message={t(errorKey(chat.error))} />
        ) : (
          <ActivityIndicator color={colors.primary} style={styles.spinner} />
        )}
      </View>
    );
  }

  const named = detail.kind !== 'direct';
  const seenUpTo = seenId ?? detail.seenMessageId;
  const lastSeenMine = seenUpTo ? items.find((m) => m.isMine && m.id <= seenUpTo)?.id : undefined;
  const subtitle =
    typing.length > 0
      ? t('chat.typing', { name: typing[0] })
      : detail.kind === 'direct'
        ? detail.activeNow
          ? t('chat.activeNow')
          : ''
        : t('chat.members', { count: detail.memberCount });
  const showTopic = detail.kind === 'circle' && !topicNotes.includes(chatId);

  const options = picked
    ? [
        { key: 'reply', label: t('posts.reply'), show: detail.canSend && !picked.deleted },
        {
          key: 'delete',
          label: t('chat.delete'),
          show: !picked.deleted && (picked.isMine || detail.isAdmin),
        },
        { key: 'report', label: t('posts.report'), show: !picked.isMine && !picked.deleted },
      ].filter((o) => o.show)
    : [];

  function choose(key: string) {
    const message = picked;
    setPicked(null);
    if (!message) return;
    if (key === 'reply') setReplyTo(message);
    if (key === 'delete') remove.mutate(message.id, { onError: fail });
    if (key === 'report') setReporting(message.id);
  }

  return (
    <KeyboardAvoidingView style={root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScreenHeader
        title={detail.title}
        onTitlePress={() =>
          router.push(
            (detail.kind === 'group'
              ? `/chats/${chatId}/info`
              : chatSource(detail.kind, detail.refId)) as Href,
          )
        }
        right={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('chat.info')}
            onPress={() => router.push(`/chats/${chatId}/info` as Href)}
            hitSlop={12}
          >
            <Ionicons name="ellipsis-horizontal" size={24} color={colors.text} />
          </Pressable>
        }
      />
      {subtitle ? (
        <AppText variant="caption" color="textSecondary" align="center">
          {subtitle}
        </AppText>
      ) : null}

      <FlatList
        data={items}
        inverted={items.length > 0}
        keyExtractor={(m) => m.id}
        contentContainerStyle={{ paddingHorizontal: layout.screenPadding, paddingVertical: 10 }}
        keyboardShouldPersistTaps="handled"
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
                named={named}
                first={!sameBlock(item, older)}
                seen={item.id === lastSeenMine && detail.kind === 'direct'}
                onLongPress={() => item.kind !== 'SYSTEM' && !item.deleted && setPicked(item)}
                onReact={(emoji, on) =>
                  react.mutate(
                    { messageId: item.id, emoji: emoji as (typeof REACTIONS)[number], on },
                    { onError: fail },
                  )
                }
                onVote={(optionIds) =>
                  vote.mutate({ messageId: item.id, optionIds }, { onError: fail })
                }
              />
            </View>
          );
        }}
        ListEmptyComponent={
          messages.isPending ? (
            <ActivityIndicator color={colors.primary} style={styles.spinner} />
          ) : (
            <AppText color="textSecondary" align="center" style={styles.spinner}>
              {t(named ? 'chat.introduce' : 'chat.sayHello')}
            </AppText>
          )
        }
      />

      {detail.canSend ? (
        <Composer chatId={chatId} replyTo={replyTo} onDone={() => setReplyTo(null)} />
      ) : (
        <View style={{ padding: 12, paddingBottom: insets.bottom + 12 }}>
          <Notice message={t(`chat.closed.${detail.closedReason ?? 'closed'}`)} />
        </View>
      )}

      {/* Reactions and what else can be done with the held message. */}
      <Modal visible={picked !== null} transparent animationType="fade">
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]}
          accessibilityLabel={t('common.close')}
          onPress={() => setPicked(null)}
        />
        <View style={styles.sheetWrap} pointerEvents="box-none">
          <View
            style={[
              styles.sheet,
              {
                backgroundColor: colors.surface,
                borderRadius: radius.lg,
                marginBottom: insets.bottom + 12,
              },
            ]}
          >
            <View style={styles.emojis}>
              {REACTIONS.map((emoji) => {
                const mine = picked?.reactions.some((r) => r.emoji === emoji && r.mine) ?? false;
                return (
                  <Pressable
                    key={emoji}
                    accessibilityRole="button"
                    accessibilityLabel={emoji}
                    accessibilityState={{ selected: mine }}
                    onPress={() => {
                      const message = picked;
                      setPicked(null);
                      if (message)
                        react.mutate(
                          { messageId: message.id, emoji, on: !mine },
                          { onError: fail },
                        );
                    }}
                    style={[styles.emoji, mine ? { backgroundColor: colors.primarySoft } : null]}
                  >
                    <AppText variant="title">{emoji}</AppText>
                  </Pressable>
                );
              })}
            </View>
            {options.map((option) => (
              <Button
                key={option.key}
                variant="secondary"
                label={option.label}
                onPress={() => choose(option.key)}
              />
            ))}
          </View>
        </View>
      </Modal>

      <ChoiceSheet
        visible={reporting !== null}
        title={t('posts.reportTitle')}
        options={REPORT_REASONS.filter((r) => r !== 'fake_profile').map((r) => ({
          id: r,
          label: t(`users.reasons.${r}`),
        }))}
        selected={[]}
        onChange={([reason]) => {
          if (!reason || !reporting) return;
          reportMessage(chatId, reporting, reason as ReportReason)
            .then(() => Alert.alert(t('posts.reportedTitle'), t('posts.reportedBody')))
            .catch(fail);
        }}
        onClose={() => setReporting(null)}
      />

      <Modal visible={showTopic} transparent animationType="fade">
        <View style={[styles.topicWrap, { backgroundColor: colors.overlay }]}>
          <View
            style={[styles.topic, { backgroundColor: colors.surface, borderRadius: radius.lg }]}
          >
            <Ionicons name="megaphone-outline" size={30} color={colors.primary} />
            <AppText variant="heading" align="center">
              {t('chat.topic.title', { name: detail.title })}
            </AppText>
            <AppText color="textSecondary" align="center">
              {t('chat.topic.body')}
            </AppText>
            <Button
              label={t('chat.topic.ok')}
              onPress={() => void prefs.set({ topicNotes: [...topicNotes, chatId] })}
            />
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  spinner: { margin: 32 },
  day: { paddingVertical: 10 },
  sheetWrap: { flex: 1, justifyContent: 'flex-end' },
  sheet: { marginHorizontal: 12, padding: 12, gap: 8 },
  emojis: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 4 },
  emoji: { padding: 4, borderRadius: 999 },
  topicWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28 },
  topic: { padding: 20, gap: 12, alignItems: 'center', alignSelf: 'stretch' },
});
