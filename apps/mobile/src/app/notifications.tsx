import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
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
import { Button } from '@/components/ui/Button';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import {
  type NotificationItem,
  type NotificationTag,
  routeFromNotification,
  tagOfNotification,
  useMarkRead,
  useNotifications,
  useUnreadCount,
} from '@/features/notifications/queries';
import { useAge } from '@/features/posts/parts';
import { flattenPages } from '@/lib/paging';
import { useTheme } from '@/theme/theme';

const ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  profile_approved: 'checkmark-circle-outline',
  profile_changes_requested: 'create-outline',
  connection_request: 'person-add-outline',
  connection_accepted: 'people-outline',
  change_request_approved: 'checkmark-done-outline',
  change_request_rejected: 'close-circle-outline',
};

const TAG_ICONS: Record<NotificationTag, keyof typeof Ionicons.glyphMap> = {
  circle: 'people-circle-outline',
  plan: 'calendar-outline',
  post: 'chatbubble-outline',
  event: 'ticket-outline',
  chat: 'chatbubbles-outline',
  connection: 'people-outline',
  account: 'notifications-outline',
};

export default function NotificationsScreen() {
  const { colors, layout, radius } = useTheme();
  const { t, i18n } = useTranslation();
  const age = useAge();
  const insets = useSafeAreaInsets();
  const list = useNotifications();
  const unread = useUnreadCount();
  const markRead = useMarkRead();
  const items = flattenPages(list.data);

  /** Names the server sends along (a circle, a person) fill the blanks in the translated text. */
  const params = (n: NotificationItem) => ({
    name: typeof n.data?.name === 'string' ? n.data.name : '',
    person: typeof n.data?.person === 'string' ? n.data.person : '',
  });

  const text = (n: NotificationItem) => ({
    title: i18n.exists(`notifications.types.${n.type}.title`)
      ? t(`notifications.types.${n.type}.title`, params(n))
      : (n.title ?? t('notifications.generic')),
    body:
      n.body ??
      (i18n.exists(`notifications.types.${n.type}.body`)
        ? t(`notifications.types.${n.type}.body`, params(n))
        : null),
  });

  function open(n: NotificationItem) {
    if (!n.readAt) markRead.mutate({ ids: [n.id] });
    const route = routeFromNotification(n.data);
    if (route) router.push(route as Href);
  }

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader
        title={t('notifications.title')}
        right={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('notifications.preferences')}
            onPress={() => router.push('/settings')}
            hitSlop={8}
            style={[styles.preferences, { backgroundColor: colors.primarySoft }]}
          >
            <Ionicons name="options-outline" size={22} color={colors.text} />
          </Pressable>
        }
      />
      {(unread.data?.count ?? 0) > 0 ? (
        <View style={[styles.markAll, { paddingHorizontal: layout.screenPadding }]}>
          <Button
            label={t('notifications.markAll')}
            variant="secondary"
            compact
            onPress={() => markRead.mutate({ all: true })}
          />
        </View>
      ) : null}
      <FlatList
        data={items}
        keyExtractor={(n) => n.id}
        contentContainerStyle={{
          paddingHorizontal: layout.screenPadding,
          paddingBottom: insets.bottom + 24,
          gap: 8,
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
        renderItem={({ item }) => {
          const { title, body } = text(item);
          const tag = tagOfNotification(item.type);
          return (
            <Pressable
              accessibilityRole="button"
              onPress={() => open(item)}
              style={[
                styles.item,
                {
                  backgroundColor: colors.surface,
                  borderColor: item.readAt ? colors.border : colors.primary,
                  borderRadius: radius.lg,
                },
              ]}
            >
              <View style={[styles.tile, { backgroundColor: colors.primarySoft }]}>
                <Ionicons
                  name={ICONS[item.type] ?? TAG_ICONS[tag]}
                  size={24}
                  color={colors.primary}
                />
              </View>
              <View style={styles.flex}>
                <AppText variant={item.readAt ? 'body' : 'bodyStrong'}>{title}</AppText>
                {body ? (
                  <AppText variant="caption" color="textSecondary">
                    {body}
                  </AppText>
                ) : null}
                <View style={styles.meta}>
                  <View style={[styles.tag, { backgroundColor: colors.primarySoft }]}>
                    <AppText variant="label" color="primary">
                      {t(`notifications.tags.${tag}`)}
                    </AppText>
                  </View>
                  <AppText variant="caption" color="textSecondary">
                    {age(item.createdAt)}
                  </AppText>
                </View>
              </View>
              {routeFromNotification(item.data) ? (
                <Ionicons
                  name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'}
                  size={20}
                  color={colors.textSecondary}
                />
              ) : null}
            </Pressable>
          );
        }}
        ListFooterComponent={
          list.isFetchingNextPage ? (
            <ActivityIndicator color={colors.primary} style={{ margin: 16 }} />
          ) : undefined
        }
        ListEmptyComponent={
          list.isPending ? (
            <ActivityIndicator color={colors.primary} style={{ margin: 32 }} />
          ) : (
            <AppText color="textSecondary" align="center" style={{ marginTop: 64 }}>
              {t('notifications.empty')}
            </AppText>
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1, gap: 2 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderWidth: 1 },
  preferences: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markAll: { alignItems: 'flex-end', paddingBottom: 8 },
  tile: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  tag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
});
