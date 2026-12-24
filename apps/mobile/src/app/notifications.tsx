import Ionicons from '@expo/vector-icons/Ionicons';
import { useQueryClient } from '@tanstack/react-query';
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
import { Brand } from '@/components/Brand';
import { ListStatus } from '@/components/ListStatus';
import { TabBarLinks } from '@/components/tabs';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { LikesCard } from '@/features/meet/LikesCard';
import { useMeetStatus } from '@/features/meet/queries';
import {
  type NotificationItem,
  useMarkRead,
  useNotifications,
  useUnreadCount,
} from '@/features/notifications/queries';
import { routeFromNotification } from '@/features/notifications/routes';
import {
  type NotificationTag,
  tagOfNotification,
  toneOfNotification,
} from '@/features/notifications/tags';
import { useAge } from '@/features/posts/parts';
import { useMe, useMyPhoto } from '@/features/profile/queries';
import { flattenPages } from '@/lib/paging';
import { useTheme } from '@/theme/theme';

const ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  profile_approved: 'checkmark-circle-outline',
  profile_changes_requested: 'create-outline',
  connection_request: 'person-add-outline',
  connection_accepted: 'people-outline',
  change_request_approved: 'checkmark-done-outline',
  change_request_rejected: 'close-circle-outline',
  meet_match: 'heart-circle-outline',
  meet_like: 'heart-outline',
  photo_verified: 'shield-checkmark-outline',
  badge_social_starter: 'ribbon-outline',
  photo_verification_rejected: 'shield-outline',
  account_warning: 'warning-outline',
  account_muted: 'volume-mute-outline',
  event_compliment: 'sparkles-outline',
  call_missed: 'call-outline',
  weekly_recap: 'stats-chart-outline',
};

const TAG_ICONS: Record<NotificationTag, keyof typeof Ionicons.glyphMap> = {
  circle: 'people-circle-outline',
  plan: 'calendar-outline',
  post: 'chatbubble-outline',
  event: 'ticket-outline',
  chat: 'chatbubbles-outline',
  thrift: 'pricetag-outline',
  news: 'megaphone-outline',
  connection: 'people-outline',
  account: 'notifications-outline',
};

/** The colours of the tag, and of the icon where there is no picture. */
const TONES = {
  usual: { ground: 'primarySoft', ink: 'primary' },
  good: { ground: 'successSoft', ink: 'success' },
  quiet: { ground: 'surfaceMuted', ink: 'textSecondary' },
} as const;

const PICTURE = 44;
const FORWARD = I18nManager.isRTL ? 'chevron-back' : 'chevron-forward';

export default function NotificationsScreen() {
  const { colors, layout, radius, shadow } = useTheme();
  const { t, i18n } = useTranslation();
  const age = useAge();
  const insets = useSafeAreaInsets();
  const list = useNotifications();
  const unread = useUnreadCount();
  const markRead = useMarkRead();
  const queryClient = useQueryClient();
  const items = flattenPages(list.data);
  const me = useMe().data;
  const myPhoto = useMyPhoto();
  const inset = { paddingHorizontal: layout.screenPadding };
  // Likes still unanswered: the latest "someone liked you" stands for all of them.
  const waiting = useMeetStatus().data?.likedYouCount ?? 0;
  const latestLike = waiting > 0 ? items.find((n) => n.type === 'meet_like') : undefined;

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
    // The likes card stands for every "someone liked you", so opening it reads them all.
    const covered = n === latestLike ? items.filter((i) => i.type === 'meet_like') : [n];
    const ids = covered.filter((i) => !i.readAt).map((i) => i.id);
    if (ids.length > 0) markRead.mutate({ ids });
    const route = routeFromNotification(n.data);
    if (!route) return;
    // The notification says something changed there: do not show the copy from before it.
    void queryClient.invalidateQueries();
    router.push(route as Href);
  }

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <View style={[styles.brand, inset]}>
        <Brand />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('tabs.profile')}
          onPress={() => router.dismissTo('/profile')}
          hitSlop={6}
        >
          <Avatar uri={myPhoto} name={me?.displayName ?? ''} size={40} />
        </Pressable>
      </View>
      <FlatList
        data={latestLike ? items.filter((n) => n.type !== 'meet_like' || n === latestLike) : items}
        keyExtractor={(n) => n.id}
        ListHeaderComponent={
          <View style={styles.head}>
            <View style={styles.title}>
              <AppText variant="title" accessibilityRole="header" style={styles.flex}>
                {t('notifications.title')}
              </AppText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('notifications.preferences')}
                onPress={() => router.push('/settings')}
                hitSlop={8}
                style={[styles.preferences, { backgroundColor: colors.primarySoft }]}
              >
                <Ionicons name="options-outline" size={20} color={colors.text} />
              </Pressable>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/promos' as Href)}
              style={styles.promos}
            >
              <Ionicons name="pricetag-outline" size={22} color={colors.primary} />
              <AppText variant="bodyStrong" style={styles.flex}>
                {t('promos.title')}
              </AppText>
              <Ionicons name={FORWARD} size={20} color={colors.textSecondary} />
            </Pressable>
            {(unread.data?.count ?? 0) > 0 ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => markRead.mutate({ all: true })}
                hitSlop={8}
                style={styles.markAll}
              >
                <AppText variant="caption" color="primary">
                  {t('notifications.markAll')}
                </AppText>
              </Pressable>
            ) : null}
          </View>
        }
        contentContainerStyle={{
          ...inset,
          paddingBottom: layout.tabBarHeight + layout.meetButtonLift + insets.bottom + 24,
          gap: 14,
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
          if (item === latestLike)
            return (
              <LikesCard count={waiting} when={age(item.createdAt)} onOpen={() => open(item)} />
            );
          const { title, body } = text(item);
          const tag = tagOfNotification(item.type);
          const tone = TONES[toneOfNotification(item.type, tag)];
          return (
            <Pressable
              accessibilityRole="button"
              onPress={() => open(item)}
              style={[
                styles.item,
                shadow.card,
                {
                  backgroundColor: colors.surface,
                  borderColor: item.readAt ? colors.border : colors.primary,
                  borderRadius: radius.lg,
                },
              ]}
            >
              {item.imageUrl ? (
                <Avatar uri={item.imageUrl} name={title} size={PICTURE} />
              ) : (
                <View style={[styles.tile, { backgroundColor: colors[tone.ground] }]}>
                  <Ionicons
                    name={ICONS[item.type] ?? TAG_ICONS[tag]}
                    size={22}
                    color={colors[tone.ink]}
                  />
                </View>
              )}
              <View style={styles.flex}>
                <AppText variant="bodyStrong">{title}</AppText>
                {body ? <AppText color="textSecondary">{body}</AppText> : null}
                <View style={styles.meta}>
                  <View style={[styles.tag, { backgroundColor: colors[tone.ground] }]}>
                    <AppText variant="label" color={tone.ink}>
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
                  name={FORWARD}
                  size={20}
                  color={colors.textSecondary}
                  style={styles.forward}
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
        ListEmptyComponent={<ListStatus query={list} emptyText={t('notifications.empty')} />}
      />
      <TabBarLinks />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1, gap: 2 },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  head: { gap: 6, paddingTop: 8 },
  title: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  promos: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  markAll: { alignSelf: 'flex-end' },
  item: { flexDirection: 'row', gap: 12, padding: 16, borderWidth: 1 },
  forward: { marginTop: 8 },
  preferences: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tile: {
    width: PICTURE,
    height: PICTURE,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  tag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
});
