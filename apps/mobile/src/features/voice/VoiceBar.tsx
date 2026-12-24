import { Ionicons } from '@expo/vector-icons';
import { type Href, router, usePathname } from 'expo-router';
import { type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { useLive } from '@/features/chat/live';
import { say } from '@/lib/say';
import { useTheme } from '@/theme/theme';
import { useVoice, voice, type VoiceSession } from './session';

/** While in a voice room, a strip above every screen says so: back to the room, microphone, leave. */
export function WithVoiceBar({ children }: { children: ReactNode }) {
  const session = useVoice();
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.flex}>
      {session ? <VoiceBar session={session} top={insets.top} /> : null}
      {/* The strip already keeps clear of the status bar; the screens below must not do it again. */}
      <SafeAreaInsetsContext.Provider value={session ? { ...insets, top: 0 } : insets}>
        <View style={styles.flex}>{children}</View>
      </SafeAreaInsetsContext.Provider>
    </View>
  );
}

function VoiceBar({ session, top }: { session: VoiceSession; top: number }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const here = `/circles/${session.circleId}`;
  const elsewhere = usePathname() !== here;
  useLive((event) => {
    if (event.type === 'resync' || (event.type === 'voice' && event.circleId === session.circleId))
      void voice
        .refresh()
        .then((inside) => inside || say(t('voice.out')))
        .catch(() => undefined);
  });
  return (
    <View style={[styles.bar, { backgroundColor: colors.success, paddingTop: top }]}>
      <Pressable
        accessibilityRole="button"
        disabled={!elsewhere}
        onPress={() => router.push(here as Href)}
        style={styles.words}
      >
        <Ionicons name="radio-outline" size={18} color="#FFFFFF" />
        <AppText variant="caption" color="textOnPrimary" numberOfLines={1} style={styles.flex}>
          {t('voice.inRoom', { name: session.circleName })}
        </AppText>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t(session.muted ? 'voice.unmute' : 'voice.mute')}
        hitSlop={8}
        onPress={() => void voice.setMuted(!session.muted).catch(() => undefined)}
        style={styles.tap}
      >
        <Ionicons name={session.muted ? 'mic-off' : 'mic'} size={20} color="#FFFFFF" />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('voice.leave')}
        hitSlop={8}
        onPress={() => void voice.leave().catch(() => undefined)}
        style={styles.tap}
      >
        <Ionicons name="exit-outline" size={20} color="#FFFFFF" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16 },
  words: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  tap: { width: 36, height: 44, alignItems: 'center', justifyContent: 'center' },
});
