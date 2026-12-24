import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { prefs, usePrefs } from '@/lib/prefs';
import { CHAT_THEMES, type ChatTheme } from '@/theme/bubbles';
import { useTheme } from '@/theme/theme';
import { useBubble } from './use-bubble';

/** The colour of my messages, in every chat on this phone. Mount it while it is open. */
export function ChatThemeSheet({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const { chatTheme } = usePrefs();
  return (
    <BottomSheet tall visible title={t('chat.theme.title')} onClose={onClose}>
      <AppText color="textSecondary">{t('chat.theme.body')}</AppText>
      <View style={styles.grid}>
        {CHAT_THEMES.map((theme) => (
          <Sample
            key={theme}
            theme={theme}
            chosen={theme === chatTheme}
            onPress={() => void prefs.set({ chatTheme: theme })}
          />
        ))}
      </View>
    </BottomSheet>
  );
}

/** A chat in small: one message of theirs, two of mine. */
function Sample({
  theme,
  chosen,
  onPress,
}: {
  theme: ChatTheme;
  chosen: boolean;
  onPress: () => void;
}) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  const { fill } = useBubble(theme);
  const mine = { backgroundColor: fill };
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: chosen }}
      accessibilityLabel={t(`chat.theme.names.${theme}`)}
      onPress={onPress}
      style={styles.sample}
    >
      <View
        style={[
          styles.page,
          {
            borderRadius: radius.md,
            borderColor: chosen ? colors.primary : colors.border,
            borderWidth: chosen ? 2 : 1,
            backgroundColor: colors.surface,
          },
        ]}
      >
        {chosen ? (
          <View style={[styles.tick, { backgroundColor: colors.primary }]}>
            <Ionicons name="checkmark" size={15} color={colors.textOnPrimary} />
          </View>
        ) : null}
        <View
          style={[
            styles.line,
            styles.theirs,
            { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
          ]}
        />
        <View style={[styles.line, styles.long, mine]} />
        <View style={[styles.line, styles.short, mine]} />
      </View>
      <AppText variant="bodyStrong" color={chosen ? 'text' : 'textSecondary'} align="center">
        {t(`chat.theme.names.${theme}`)}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 20, paddingBottom: 8 },
  sample: { width: 124, gap: 8 },
  page: { height: 144, justifyContent: 'flex-end', gap: 7, padding: 11 },
  tick: {
    position: 'absolute',
    top: 8,
    end: 8,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  line: { height: 16, borderRadius: 8 },
  theirs: { width: 62, borderWidth: 1 },
  long: { width: 70, alignSelf: 'flex-end' },
  short: { width: 42, alignSelf: 'flex-end' },
});
