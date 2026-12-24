import Ionicons from '@expo/vector-icons/Ionicons';
import { type Href, router } from 'expo-router';
import { I18nManager, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { useAge } from '@/features/posts/parts';
import { useTheme } from '@/theme/theme';
import { systemPreview } from './logic';
import { type ChatRow, useOpenChat } from './queries';

/** `onHold`: what else can be done with a chat between people. */
export function ChatListRow({ chat, onHold }: { chat: ChatRow; onHold?: () => void }) {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const age = useAge(true);
  const open = useOpenChat();
  const last = chat.lastMessage;
  // Until somebody writes, the line says where the games are.
  const quiet = !last || (last.kind === 'GAME' && chat.unread === 0);
  const preview =
    onHold && quiet
      ? t('chat.preview.hold')
      : last
        ? last.kind === 'SYSTEM'
          ? t(`chat.preview.${systemPreview(last)}`)
          : last.text || t(`chat.preview.${last.kind}`)
        : t(chat.kind === 'circle' ? 'chat.preview.quietGroup' : 'chat.preview.none');
  const prefix = last && !last.isMine && chat.kind !== 'direct' && last.senderName;
  const time = last ? age(last.at) : '';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${chat.title}. ${preview}`}
      onPress={() =>
        chat.conversationId
          ? router.push(`/chats/${chat.conversationId}` as Href)
          : chat.kind !== 'group' && open.mutate({ kind: chat.kind, refId: chat.refId })
      }
      onLongPress={onHold}
      accessibilityActions={
        onHold ? [{ name: 'longpress', label: t('chat.menu.open') }] : undefined
      }
      onAccessibilityAction={onHold}
      style={[styles.row, { minHeight: layout.minTouchTarget }]}
    >
      <View>
        <Avatar uri={chat.imageUrl} name={chat.title} size={56} square={chat.kind === 'circle'} />
        {chat.activeNow ? (
          <View
            style={[
              styles.active,
              { backgroundColor: colors.success, borderColor: colors.surface },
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
  flex: { flex: 1 },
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
});
