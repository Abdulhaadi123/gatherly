import Ionicons from '@expo/vector-icons/Ionicons';
import { type Href, router, usePathname, useSegments } from 'expo-router';
import { type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { useLive } from '@/features/chat/live';
import { useTheme } from '@/theme/theme';
import { useVoice, voice, voicePath, type VoiceSession } from './session';

/** While the talk goes on and the room itself is not open, a card floats over every page: back to it. */
export function WithVoiceCard({ children }: { children: ReactNode }) {
  const session = useVoice();
  return (
    <View style={styles.flex}>
      {children}
      {session ? <VoiceCard session={session} /> : null}
    </View>
  );
}

/** In a chat right under its title and tabs: the bottom is where people read and write. */
const UNDER_CHAT_TITLE = 122;
/** What a page keeps free at its top for the card. */
export const CARD_ROOM = 76;

/** Where it floats: clear of the round "+" and of the buttons under a form. */
function usePlace(pathname: string) {
  const { layout } = useTheme();
  const insets = useSafeAreaInsets();
  const onTabs = (useSegments() as string[])[0] === '(tabs)';
  if (/^\/chats\/(?!new)[^/]+$/.test(pathname))
    return { start: 16, end: 16, top: insets.top + UNDER_CHAT_TITLE };
  // Its buttons scroll with the page; beside the back arrow nothing is in the way.
  if (pathname === '/circles/new') return { start: 64, end: 16, top: insets.top + 1 };
  const underForm = /\/(new|edit|sell)$/.test(pathname);
  return {
    start: 16,
    // Beside the "+" of the tabs, not on it.
    end: onTabs ? 90 : 16,
    bottom:
      insets.bottom +
      (onTabs ? layout.tabBarHeight + layout.meetButtonLift - 5 : underForm ? 140 : 90),
  };
}

function VoiceCard({ session }: { session: VoiceSession }) {
  const { colors, radius, shadow } = useTheme();
  const { t } = useTranslation();
  const pathname = usePathname();
  const place = usePlace(pathname);
  const room = voicePath(session.circleId);
  useLive((event) => {
    if (event.type === 'resync' || (event.type === 'voice' && event.circleId === session.circleId))
      void voice.refresh().catch(() => undefined);
  });

  if (pathname === room) return null;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push(room as Href)}
      style={[
        styles.card,
        shadow.floating,
        place,
        {
          backgroundColor: colors.surface,
          borderColor: colors.success,
          borderRadius: radius.lg,
        },
      ]}
    >
      <View style={[styles.mic, { backgroundColor: colors.success }]}>
        <Ionicons name={session.muted ? 'mic-off' : 'mic'} size={20} color={colors.textOnPrimary} />
      </View>
      <View style={styles.flex}>
        <AppText variant="bodyStrong" numberOfLines={1}>
          {t('voice.room', { name: session.circleName })}
        </AppText>
        <AppText variant="caption" color="textSecondary" numberOfLines={1}>
          {t('voice.active')}
        </AppText>
      </View>
      <Ionicons name="chevron-up" size={20} color={colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1.5,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  mic: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
});
