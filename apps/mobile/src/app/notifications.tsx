import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import {
  ActivityIndicator,
  FlatList,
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
  routeFromNotification,
  useMarkRead,
  useNotifications,
  useUnreadCount,
} from '@/features/notifications/queries';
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

export default function NotificationsScreen() {
  const { colors, layout, radius } = useTheme();
  const { t, i18n } = useTranslation();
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
          (unread.data?.count ?? 0) > 0 ? (
            <Button
              label={t('notifications.markAll')}
              variant="secondary"
              compact
              onPress={() => markRead.mutate({ all: true })}
            />
          ) : null
        }
      />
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
              <Ionicons
                name={ICONS[item.type] ?? 'notifications-outline'}
                size={24}
                color={colors.primary}
              />
              <View style={styles.flex}>
                <AppText variant={item.readAt ? 'body' : 'bodyStrong'}>{title}</AppText>
                {body ? (
                  <AppText variant="caption" color="textSecondary">
                    {body}
                  </AppText>
                ) : null}
                <AppText variant="caption" color="textSecondary">
                  {new Date(item.createdAt).toLocaleString(i18n.language)}
                </AppText>
              </View>
              {!item.readAt ? (
                <View style={[styles.dot, { backgroundColor: colors.primary }]} />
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
  dot: { width: 10, height: 10, borderRadius: 5 },
});
