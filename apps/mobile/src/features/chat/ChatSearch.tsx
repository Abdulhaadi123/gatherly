import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  I18nManager,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { errorKey } from '@/features/auth/errors';
import { flattenPages } from '@/lib/paging';
import { useSettled } from '@/lib/use-settled';
import { useTheme } from '@/theme/theme';
import { MIN_SEARCH } from './logic';
import { type Message, useChatSearch } from './queries';

interface ChatSearchProps {
  chatId: string;
  /** "Search this chat", said the way that fits the chat. */
  label: string;
  onPick: (message: Message) => void;
  onClose: () => void;
}

/** A box over the messages: words to look for, and under it who said them and when. */
export function ChatSearch({ chatId, label, onPick, onClose }: ChatSearchProps) {
  const { colors, layout, radius, shadow, fontFamily } = useTheme();
  const { t, i18n } = useTranslation();
  const [text, setText] = useState('');
  const words = useSettled(text.trim());
  const search = useChatSearch(chatId, words);
  const found = flattenPages(search.data);
  const line = { borderTopColor: colors.border };

  const note =
    words.length < MIN_SEARCH
      ? t('chat.find.short')
      : search.isError
        ? t(errorKey(search.error))
        : search.isSuccess && found.length === 0
          ? t('chat.find.nothing')
          : null;

  return (
    <View
      style={[
        styles.card,
        shadow.card,
        {
          marginHorizontal: layout.screenPadding,
          borderRadius: radius.lg,
          borderColor: colors.border,
          backgroundColor: colors.surface,
        },
      ]}
    >
      <View style={styles.field}>
        <Ionicons name="search" size={20} color={colors.textSecondary} />
        <TextInput
          value={text}
          onChangeText={setText}
          autoFocus
          returnKeyType="search"
          maxLength={60}
          placeholder={label}
          placeholderTextColor={colors.textSecondary}
          accessibilityLabel={label}
          style={[
            styles.input,
            {
              color: colors.text,
              fontFamily: fontFamily.regular,
              textAlign: I18nManager.isRTL ? 'right' : 'left',
            },
          ]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          onPress={onClose}
          hitSlop={14}
        >
          <Ionicons name="close" size={20} color={colors.text} />
        </Pressable>
      </View>
      {note ? (
        <AppText variant="caption" color="textSecondary" style={[styles.note, line]}>
          {note}
        </AppText>
      ) : search.isPending ? (
        <ActivityIndicator color={colors.primary} style={[styles.note, line]} />
      ) : (
        <FlatList
          data={found}
          keyExtractor={(message) => message.id}
          style={[styles.found, line]}
          keyboardShouldPersistTaps="handled"
          onEndReached={() =>
            search.hasNextPage && !search.isFetchingNextPage && void search.fetchNextPage()
          }
          onEndReachedThreshold={0.4}
          renderItem={({ item, index }) => (
            <Pressable
              accessibilityRole="button"
              onPress={() => onPick(item)}
              style={[styles.row, index > 0 && [styles.next, line]]}
            >
              <View style={styles.who}>
                <AppText variant="caption" color="primary" numberOfLines={1} style={styles.flex}>
                  {item.isMine ? t('games.you') : (item.sender?.displayName ?? t('chat.someone'))}
                </AppText>
                <AppText variant="caption" color="textSecondary">
                  {new Date(item.createdAt).toLocaleDateString(i18n.language, {
                    day: 'numeric',
                    month: 'short',
                  })}
                </AppText>
              </View>
              <AppText numberOfLines={2}>{item.body}</AppText>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { borderWidth: 1, marginVertical: 8 },
  field: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 },
  input: { flex: 1, height: 52, fontSize: 16, paddingVertical: 0 },
  note: { padding: 14, borderTopWidth: 1 },
  found: { maxHeight: 300, borderTopWidth: 1 },
  row: { paddingHorizontal: 14, paddingVertical: 10, gap: 2 },
  next: { borderTopWidth: 1 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
