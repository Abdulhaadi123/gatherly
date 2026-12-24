import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppModal } from '@/components/ui/AppModal';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { ChoiceSheet } from '@/components/ui/ChoiceSheet';
import { REPORT_REASONS, type ReportReason } from '@/features/friends/queries';
import { sayError } from '@/lib/say';
import { useTheme } from '@/theme/theme';
import { REACTIONS } from './logic';
import {
  type ChatDetail,
  type Message,
  reportMessage,
  useDeleteMessage,
  useReact,
} from './queries';

interface MessageActionsProps {
  chat: ChatDetail;
  message: Message;
  onReply: () => void;
  onClose: () => void;
}

/** Reactions, and what else can be done with a held message. Mount it while it is held. */
export function MessageActions({ chat, message, onReply, onClose }: MessageActionsProps) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const chatId = chat.conversationId;
  const react = useReact(chatId);
  const remove = useDeleteMessage(chatId);
  const [reporting, setReporting] = useState(false);

  if (reporting)
    return (
      <ChoiceSheet
        visible
        title={t('posts.reportTitle')}
        options={REPORT_REASONS.filter((r) => r !== 'fake_profile').map((r) => ({
          id: r,
          label: t(`users.reasons.${r}`),
        }))}
        selected={[]}
        onChange={([reason]) => {
          if (!reason) return;
          reportMessage(chatId, message.id, reason as ReportReason)
            .then(() => Alert.alert(t('posts.reportedTitle'), t('posts.reportedBody')))
            .catch(sayError);
        }}
        onClose={onClose}
      />
    );

  const button = (label: string, onPress: () => void) => (
    <Button variant="secondary" label={label} onPress={onPress} />
  );
  return (
    <AppModal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable
        style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]}
        accessibilityLabel={t('common.close')}
        onPress={onClose}
      />
      <View style={styles.wrap} pointerEvents="box-none">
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
              const mine = message.reactions.some((r) => r.emoji === emoji && r.mine);
              return (
                <Pressable
                  key={emoji}
                  accessibilityRole="button"
                  accessibilityLabel={emoji}
                  accessibilityState={{ selected: mine }}
                  onPress={() => {
                    onClose();
                    react.mutate({ messageId: message.id, emoji, on: !mine });
                  }}
                  style={[styles.emoji, mine ? { backgroundColor: colors.primarySoft } : null]}
                >
                  <AppText variant="title">{emoji}</AppText>
                </Pressable>
              );
            })}
          </View>
          {chat.canSend
            ? button(t('posts.reply'), () => {
                onClose();
                onReply();
              })
            : null}
          {/* A game is called off on its own screen, for both players. */}
          {!message.game && (message.isMine || chat.isAdmin)
            ? button(t('chat.delete'), () => {
                onClose();
                remove.mutate(message.id);
              })
            : null}
          {message.isMine ? null : button(t('posts.report'), () => setReporting(true))}
        </View>
      </View>
    </AppModal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'flex-end' },
  sheet: { marginHorizontal: 12, padding: 12, gap: 8 },
  emojis: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 4 },
  emoji: { padding: 4, borderRadius: 999 },
});
