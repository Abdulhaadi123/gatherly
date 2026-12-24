import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { type Href, router, useIsFocused } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { mediaSource } from '@/lib/media';
import { usePictureShape } from '@/lib/picture-shape';
import { useTheme } from '@/theme/theme';
import { clipInView, setSound } from './clips';

/** Loops without sound until the person asks for it. */
function Silent({ uri }: { uri: string }) {
  const { t } = useTranslation();
  const [sound, setSoundOn] = useState(false);
  const player = useVideoPlayer(uri, (created) => {
    created.loop = true;
    created.muted = true;
    created.play();
  });

  return (
    <>
      <VideoView
        player={player}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        nativeControls={false}
        surfaceType="textureView"
        // The whole clip is one button; the picture itself must not take the tap.
        pointerEvents="none"
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t(sound ? 'posts.clip.mute' : 'posts.clip.unmute')}
        hitSlop={10}
        onPress={() => {
          setSound(player, !sound);
          setSoundOn(!sound);
        }}
        style={styles.sound}
      >
        <Ionicons name={sound ? 'volume-high' : 'volume-mute'} size={18} color="#FFFFFF" />
      </Pressable>
    </>
  );
}

/** An event's clip in a list: it plays while it is the one in view; a tap opens it full screen. */
export function FeedClip({
  postId,
  uri,
  poster,
}: {
  postId: string;
  uri: string;
  poster?: string;
}) {
  const { radius } = useTheme();
  const { t } = useTranslation();
  const focused = useIsFocused();
  const inView = clipInView.useIs(postId);
  const shape = usePictureShape(poster, 3 / 4);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('posts.playVideo')}
      onPress={() => router.push(`/posts/${postId}/clip` as Href)}
      style={[styles.frame, { aspectRatio: shape.ratio, borderRadius: radius.md }]}
    >
      {poster ? (
        <Image
          source={mediaSource(poster)}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          onLoad={shape.onLoad}
          recyclingKey={postId}
        />
      ) : null}
      {inView && focused ? (
        <Silent uri={uri} />
      ) : (
        <View style={styles.sound}>
          <Ionicons name="play" size={18} color="#FFFFFF" />
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  frame: { width: '100%', overflow: 'hidden', backgroundColor: '#000000' },
  sound: {
    position: 'absolute',
    end: 12,
    bottom: 12,
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.65)',
  },
});
