import Ionicons from '@expo/vector-icons/Ionicons';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/theme/theme';
import { clockOf } from './logic';

/** A voice note: play, pause and how long it is. */
export function VoiceNote({ url, durationMs }: { url: string; durationMs: number }) {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const player = useAudioPlayer(url);
  const status = useAudioPlayerStatus(player);
  const playing = status.playing;
  const done = durationMs > 0 ? Math.min(1, (status.currentTime * 1000) / durationMs) : 0;

  async function toggle() {
    if (playing) return player.pause();
    // Played to the end: start again from the beginning.
    if (status.didJustFinish || done >= 0.99) await player.seekTo(0);
    player.play();
  }

  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t(playing ? 'chat.pause' : 'chat.play')}
        onPress={() => void toggle()}
        style={[
          styles.button,
          {
            width: layout.minTouchTarget,
            height: layout.minTouchTarget,
            backgroundColor: colors.primarySoft,
          },
        ]}
      >
        <Ionicons name={playing ? 'pause' : 'play'} size={20} color={colors.primary} />
      </Pressable>
      <View style={[styles.track, { backgroundColor: colors.border }]}>
        <View style={[styles.fill, { width: `${done * 100}%`, backgroundColor: colors.primary }]} />
      </View>
      <AppText variant="caption" color="textSecondary">
        {clockOf(durationMs)}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 190 },
  button: { borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  track: { flex: 1, height: 4, borderRadius: 2, overflow: 'hidden' },
  fill: { height: '100%' },
});
