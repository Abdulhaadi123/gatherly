import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useFocusEffect } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useCallback, useId } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { mediaSource } from '@/lib/media';
import { createOneOf } from '@/lib/one-of';
import { usePictureShape } from '@/lib/picture-shape';
import { useTheme } from '@/theme/theme';

/** Which video on screen is playing. Only one at a time, and none until someone presses play. */
const playing = createOneOf();

function Player({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (created) => created.play());
  return (
    <VideoView
      player={player}
      style={StyleSheet.absoluteFill}
      contentFit="contain"
      nativeControls
      // A surface view ignores rounded corners and lags behind when a list scrolls.
      surfaceType="textureView"
    />
  );
}

/** The mark over a poster. */
export function PlayBadge() {
  const { colors } = useTheme();
  return (
    <View style={styles.play}>
      <Ionicons name="play" size={26} color={colors.primary} style={styles.nudge} />
    </View>
  );
}

/** A post's video: its poster until pressed, so a feed never loads videos nobody watches. */
export function PostVideo({ uri, poster }: { uri: string; poster?: string }) {
  const { radius } = useTheme();
  const { t } = useTranslation();
  const id = useId();
  const active = playing.useIs(id);
  const shape = usePictureShape(poster, 4 / 3);

  // Leaving the screen stops the sound.
  useFocusEffect(
    useCallback(
      () => () => {
        if (playing.is(id)) playing.set(null);
      },
      [id],
    ),
  );

  return (
    <View style={[styles.frame, { aspectRatio: shape.ratio, borderRadius: radius.md }]}>
      {active ? (
        <Player uri={uri} />
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('posts.playVideo')}
          onPress={() => playing.set(id)}
          style={styles.poster}
        >
          {poster ? (
            <Image
              source={mediaSource(poster)}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              onLoad={shape.onLoad}
            />
          ) : null}
          <PlayBadge />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { width: '100%', overflow: 'hidden', backgroundColor: '#000000' },
  poster: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  play: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  // The triangle's weight is left of its box.
  nudge: { marginStart: 3 },
});
