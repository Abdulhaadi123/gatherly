import Ionicons from '@expo/vector-icons/Ionicons';
import { useQueryClient } from '@tanstack/react-query';
import { type Href, router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Notice } from '@/components/ui/Notice';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { UnderlineTabs } from '@/components/ui/UnderlineTabs';
import { errorKey } from '@/features/auth/errors';
import { CallButton } from '@/features/calls/CallButton';
import { useMe } from '@/features/profile/queries';
import { useVoice } from '@/features/voice/session';
import { CARD_ROOM } from '@/features/voice/VoiceCard';
import { VoiceRoomTab } from '@/features/voice/VoiceRoomTab';
import { prefs, usePrefs } from '@/lib/prefs';
import { useTheme } from '@/theme/theme';
import { ChatOptions, TopicNote } from './ChatOptions';
import { ChatSearch } from './ChatSearch';
import { Composer } from './Composer';
import { live, useLive, useTyping } from './live';
import { chatSource, readEveryMs } from './logic';
import { BackToNewest, MessageList } from './MessageList';
import {
  type ChatDetail,
  type Message,
  messagesKey,
  useCatchUp,
  useChat,
  useLiveMessages,
  useMessages,
  useReading,
} from './queries';

/** One chat: its messages, newest at the bottom, and the box to write in. */
export function Conversation({ chatId }: { chatId: string }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const chat = useChat(chatId);

  if (chat.data) return <OpenChat chat={chat.data} />;
  return (
    <View style={[styles.root, { backgroundColor: colors.surface, paddingTop: insets.top }]}>
      <ScreenHeader title={t('tabs.chat')} />
      {chat.isError ? (
        <Notice tone="error" message={t(errorKey(chat.error))} />
      ) : (
        <ActivityIndicator color={colors.primary} style={styles.spinner} />
      )}
    </View>
  );
}

const LOUNGE_TABS = ['messages', 'voice'] as const;

function OpenChat({ chat }: { chat: ChatDetail }) {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const client = useQueryClient();
  const chatId = chat.conversationId;
  const myId = useMe().data?.id;
  const newest = useMessages(chatId).data?.pages[0]?.items[0]?.id;
  const catchUp = useCatchUp(chatId);
  const takeOver = useLiveMessages(chatId, myId);
  const [typing, noteTyping] = useTyping(chatId);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [seenId, setSeenId] = useState(chat.seenMessageId);
  const [tab, setTab] = useState<(typeof LOUNGE_TABS)[number]>('messages');
  const [open, setOpen] = useState<'options' | 'search' | 'topic' | null>(null);
  const [until, setUntil] = useState<string>();
  const talk = useVoice();
  const { safetyNoteSeen } = usePrefs();
  const lounge = chat.kind === 'circle';
  const direct = chat.kind === 'direct';

  useEffect(() => live.enter(chatId), [chatId]);
  useLive((event) => {
    if (!('conversationId' in event) || event.conversationId !== chatId) return;
    if (event.type === 'subscribed') void catchUp().catch(() => undefined);
    if (event.type === 'read') setSeenId(event.messageId);
    noteTyping(event);
    takeOver(event);
  });

  // Whatever is on screen has been seen.
  useReading(chatId, newest, until ? null : readEveryMs(chat));

  // Messages may have arrived or changed while this screen was not listening.
  useEffect(() => {
    void client.invalidateQueries({ queryKey: messagesKey(chatId) });
  }, [client, chatId]);

  const subtitle = lounge
    ? t('chat.topic.title')
    : typing.length > 0
      ? t('chat.typing', { name: typing[0] })
      : direct
        ? chat.activeNow
          ? t('chat.activeNow')
          : ''
        : t('chat.members', { count: chat.memberCount });
  const closeSafetyNote = () => void prefs.set({ safetyNoteSeen: true });

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: colors.surface, paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScreenHeader
        title={chat.title}
        subtitle={subtitle}
        photo={{ uri: chat.imageUrl, square: lounge }}
        leads={lounge}
        onTitlePress={() =>
          router.push(
            (chat.kind === 'group'
              ? `/chats/${chatId}/info`
              : chatSource(chat.kind, chat.refId)) as Href,
          )
        }
        onSubtitlePress={lounge ? () => setOpen('topic') : undefined}
        right={
          <View style={styles.headerRight}>
            {direct && chat.canSend ? <CallButton chatId={chatId} /> : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('chat.options')}
              onPress={() => setOpen('options')}
              hitSlop={12}
            >
              <Ionicons name="ellipsis-horizontal" size={24} color={colors.text} />
            </Pressable>
          </View>
        }
      />
      {open === 'search' ? (
        <ChatSearch
          chatId={chatId}
          label={t(direct ? 'chat.find.chat' : 'chat.find.group')}
          onPick={(message) => {
            setOpen(null);
            setTab('messages');
            // The last message is where the chat is anyway.
            setUntil(message.id === newest ? undefined : message.id);
          }}
          onClose={() => setOpen(null)}
        />
      ) : lounge ? (
        <UnderlineTabs
          tabs={LOUNGE_TABS}
          selected={tab}
          onSelect={setTab}
          label={(key) => t(`chat.loungeTabs.${key}`)}
        />
      ) : null}

      {tab === 'voice' ? (
        <ScrollView
          contentContainerStyle={{
            padding: layout.screenPadding,
            // A talk going on somewhere has its card here.
            paddingTop: layout.screenPadding + (talk ? CARD_ROOM : 0),
          }}
        >
          <VoiceRoomTab circleId={chat.refId} circleName={chat.title} isMember />
        </ScrollView>
      ) : (
        <>
          <View style={styles.root}>
            <MessageList
              // Another part of the chat starts at its own end.
              key={until ?? 'newest'}
              chat={{ ...chat, seenMessageId: seenId }}
              myId={myId}
              until={until}
              onReply={setReplyTo}
            />
          </View>
          {until ? (
            <View style={[styles.foot, { paddingBottom: insets.bottom + 12 }]}>
              <BackToNewest onPress={() => setUntil(undefined)} />
            </View>
          ) : chat.canSend ? (
            <Composer
              chat={chat}
              quiet={newest === undefined}
              replyTo={replyTo}
              onVoice={() => setTab('voice')}
              onDone={() => setReplyTo(null)}
            />
          ) : (
            <View style={[styles.foot, { paddingBottom: insets.bottom + 12 }]}>
              <Notice message={t(`chat.closed.${chat.closedReason ?? 'closed'}`)} />
            </View>
          )}
        </>
      )}

      {open === 'options' ? (
        <ChatOptions chat={chat} onSearch={() => setOpen('search')} onClose={() => setOpen(null)} />
      ) : null}
      {open === 'topic' ? <TopicNote onClose={() => setOpen(null)} /> : null}

      {/* The first private chat of all says once how to stay safe. */}
      {direct && !safetyNoteSeen ? (
        <Dialog
          title={t('chat.safety.title')}
          body={t('chat.safety.body')}
          onClose={closeSafetyNote}
        >
          <Button variant="outlined" label={t('chat.safety.ok')} onPress={closeSafetyNote} />
        </Dialog>
      ) : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 22 },
  spinner: { margin: 32 },
  foot: { paddingHorizontal: 16, paddingTop: 12 },
});
