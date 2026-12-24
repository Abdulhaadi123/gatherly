import Ionicons from '@expo/vector-icons/Ionicons';
import { type Href, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { useUnreadCount } from '@/features/notifications/queries';
import { useTheme } from '@/theme/theme';
import { ChatRows } from './ChatRows';
import { CircleRows } from './CircleRows';
import { CHAT_TABS, type ChatTab } from './logic';

/** The Chat tab: talking with people and event guests, and the way to my circles. */
export function ChatList() {
  const { colors, layout, radius } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<ChatTab>('people');
  const unread = useUnreadCount().data?.count ?? 0;
  const size = layout.minTouchTarget + 6;

  return (
    <View style={[styles.root, { backgroundColor: colors.surface, paddingTop: insets.top }]}>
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
                  backgroundColor: selected ? colors.primary : colors.buttonMuted,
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

      {tab === 'circles' ? <CircleRows /> : <ChatRows key={tab} tab={tab} />}
    </View>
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
});
