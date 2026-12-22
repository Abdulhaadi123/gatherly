import { Ionicons } from '@expo/vector-icons';
import { type Href, router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  I18nManager,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { errorKey } from '@/features/auth/errors';
import { useUnreadCount } from '@/features/notifications/queries';
import { flattenPages } from '@/lib/paging';
import { useTheme } from '@/theme/theme';
import { CHAT_TABS, type ChatTab } from './logic';
import { type ChatRow, useChats, useOpenChat } from './queries';

const EMPTY_ACTION = {
  people: '/chats/new',
  circles: '/discover?tab=circles',
  events: '/discover?tab=events',
} as const;

/** The Chat tab: people, circles and events, the most recently active first. */
export function ChatList() {
  const { colors, layout, radius, shadow } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<ChatTab>('people');
  const list = useChats(tab);
  const unread = useUnreadCount().data?.count ?? 0;
  const { refetch } = list;
  const size = layout.minTouchTarget + 6;

  // Circle chats send no inbox signal, so the list is read again whenever it is shown.
  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <View style={[styles.header, { paddingHorizontal: layout.screenPadding }]}>
        <AppText variant="display" accessibilityRole="header" style={styles.flex}>
          {t('tabs.chat')}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('chat.newMessage')}
          onPress={() => router.push('/chats/new' as Href)}
          style={[
            styles.square,
            { width: size, height: size, borderRadius: radius.md, backgroundColor: colors.primary },
          ]}
        >
          <Ionicons name="create-outline" size={22} color={colors.textOnPrimary} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('header.notifications')}
          onPress={() => router.push('/notifications')}
          style={[styles.square, { width: size, height: size }]}
        >
          <Ionicons name="notifications-outline" size={24} color={colors.text} />
          {unread > 0 ? <View style={[styles.dot, { backgroundColor: colors.danger }]} /> : null}
        </Pressable>
      </View>

      <View style={[styles.tabs, { paddingHorizontal: layout.screenPadding }]}>
        {CHAT_TABS.map((key) => {
          const selected = tab === key;
          return (
            <Pressable
              key={key}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => setTab(key)}
              style={[
                styles.tab,
                {
                  minHeight: layout.minTouchTarget,
                  borderRadius: radius.md,
                  backgroundColor: selected ? colors.primary : colors.surfaceMuted,
                },
              ]}
            >
              <AppText variant="bodyStrong" color={selected ? 'textOnPrimary' : 'textSecondary'}>
                {t(`chat.tabs.${key}`)}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      <FlatList
        data={flattenPages(list.data)}
        keyExtractor={(row) => `${row.kind}:${row.refId}`}
        contentContainerStyle={{
          paddingHorizontal: layout.screenPadding,
          paddingBottom: layout.tabBarHeight + layout.meetButtonLift + insets.bottom + 24,
        }}
        refreshControl={
          <RefreshControl
            refreshing={list.isRefetching && !list.isFetchingNextPage}
            onRefresh={() => void list.refetch()}
            tintColor={colors.primary}
          />
        }
        onEndReached={() =>
          list.hasNextPage && !list.isFetchingNextPage && void list.fetchNextPage()
        }
        onEndReachedThreshold={0.4}
        renderItem={({ item }) => <Row chat={item} />}
        ListEmptyComponent={
          list.isPending ? (
            <ActivityIndicator color={colors.primary} style={styles.spinner} />
          ) : (
            <View style={styles.empty}>
              <View
                style={[styles.emptyIcon, shadow.card, { backgroundColor: colors.primarySoft }]}
              >
                <Ionicons name="chatbubbles-outline" size={32} color={colors.primary} />
              </View>
              <AppText variant="heading" align="center">
                {list.isError ? t(errorKey(list.error)) : t(`chat.empty.${tab}.title`)}
              </AppText>
              {list.isError ? (
                <Button label={t('common.retry')} onPress={() => void list.refetch()} />
              ) : (
                <>
                  <AppText color="textSecondary" align="center">
                    {t(`chat.empty.${tab}.body`)}
                  </AppText>
                  <Button
                    label={t(`chat.empty.${tab}.action`)}
                    onPress={() => router.push(EMPTY_ACTION[tab] as Href)}
                  />
                </>
              )}
            </View>
          )
        }
      />
    </View>
  );
}

function Row({ chat }: { chat: ChatRow }) {
  const { colors, layout } = useTheme();
  const { t, i18n } = useTranslation();
  const open = useOpenChat();
  const last = chat.lastMessage;
  const preview = last
    ? last.kind === 'SYSTEM'
      ? t('chat.preview.system')
      : last.text || t(`chat.preview.${last.kind}`)
    : t('chat.preview.none');
  const prefix = last && !last.isMine && chat.kind !== 'direct' && last.senderName;
  const when = last ? new Date(last.at) : null;
  const time = when
    ? when.toDateString() === new Date().toDateString()
      ? when.toLocaleTimeString(i18n.language, { hour: 'numeric', minute: '2-digit' })
      : when.toLocaleDateString(i18n.language, { day: 'numeric', month: 'short' })
    : '';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${chat.title}. ${preview}`}
      onPress={() =>
        chat.conversationId
          ? router.push(`/chats/${chat.conversationId}` as Href)
          : chat.kind !== 'group' && open.mutate({ kind: chat.kind, refId: chat.refId })
      }
      style={[styles.row, { minHeight: layout.minTouchTarget }]}
    >
      <View>
        <Avatar uri={chat.imageUrl} name={chat.title} size={56} />
        {chat.activeNow ? (
          <View
            style={[
              styles.active,
              { backgroundColor: colors.success, borderColor: colors.background },
            ]}
          />
        ) : null}
      </View>
      <View style={styles.flex}>
        <AppText variant="bodyStrong" numberOfLines={1}>
          {chat.title}
        </AppText>
        <AppText
          color={chat.unread > 0 ? 'text' : 'textSecondary'}
          variant={chat.unread > 0 ? 'bodyStrong' : 'body'}
          numberOfLines={1}
        >
          {prefix ? `${prefix}: ` : ''}
          {preview}
        </AppText>
      </View>
      <View style={styles.side}>
        <AppText variant="caption" color="textSecondary">
          {time}
        </AppText>
        <View style={styles.marks}>
          {chat.muted ? (
            <Ionicons
              name="notifications-off-outline"
              size={16}
              color={colors.textSecondary}
              style={I18nManager.isRTL ? styles.mirrored : null}
            />
          ) : null}
          {chat.unread > 0 ? (
            <View style={[styles.badge, { backgroundColor: colors.primary }]}>
              <AppText variant="label" color="textOnPrimary">
                {chat.unread > 99 ? '99+' : String(chat.unread)}
              </AppText>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  square: { alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 12, end: 13, width: 9, height: 9, borderRadius: 5 },
  tabs: { flexDirection: 'row', gap: 8, paddingBottom: 12 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10 },
  active: {
    position: 'absolute',
    bottom: 0,
    end: 0,
    width: 15,
    height: 15,
    borderRadius: 8,
    borderWidth: 2.5,
  },
  side: { alignItems: 'flex-end', gap: 6 },
  marks: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 20 },
  mirrored: { transform: [{ scaleX: -1 }] },
  badge: {
    minWidth: 20,
    paddingHorizontal: 6,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spinner: { margin: 32 },
  empty: { alignItems: 'center', gap: 12, paddingTop: 56, paddingHorizontal: 12 },
  emptyIcon: {
    width: 76,
    height: 76,
    borderRadius: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
