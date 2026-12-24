import Ionicons from '@expo/vector-icons/Ionicons';
import { useEvent } from 'expo';
import { type Href, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useVideoPlayer, VideoView } from 'expo-video';
import { type ReactNode, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { errorKey } from '@/features/auth/errors';
import { sayError } from '@/lib/say';
import { setSound, useRemoveClip } from './clips';
import { AuthorAvatar } from './parts';
import { type Post, reportPost, useLike, usePost } from './queries';

const WHITE = '#FFFFFF';
const TICK_SECONDS = 0.25;

function Round({ label, icon, onPress }: { label: string; icon: IconName; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={styles.icon}
    >
      <Ionicons name={icon} size={26} color={WHITE} />
    </Pressable>
  );
}
type IconName = keyof typeof Ionicons.glyphMap;

/** One clip on the whole screen, with its sound on. `removable`: I shared it, or it is my event. */
export function ClipViewer({ postId, removable }: { postId: string; removable: boolean }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const post = usePost(postId);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)'));

  return (
    <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom + 8 }]}>
      <StatusBar style="light" />
      {post.data?.videoUrl ? (
        <Playing
          post={post.data}
          uri={post.data.videoUrl}
          removable={removable || post.data.isMine}
          onClose={close}
        />
      ) : (
        <>
          <View style={styles.bar}>
            <Round label={t('common.close')} icon="close" onPress={close} />
          </View>
          <View style={styles.center}>
            {post.isPending ? (
              <ActivityIndicator color={WHITE} />
            ) : (
              <AppText align="center" style={styles.white}>
                {t(post.error ? errorKey(post.error) : 'errors.post_not_found')}
              </AppText>
            )}
          </View>
        </>
      )}
    </View>
  );
}

function Playing({
  post,
  uri,
  removable,
  onClose,
}: {
  post: Post;
  uri: string;
  removable: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const like = useLike();
  const remove = useRemoveClip();
  const [sound, setSoundOn] = useState(true);
  const [asking, setAsking] = useState<'options' | 'report' | 'remove' | null>(null);
  const player = useVideoPlayer(uri, (created) => {
    created.loop = true;
    created.timeUpdateEventInterval = TICK_SECONDS;
    created.play();
  });
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });
  const { status } = useEvent(player, 'statusChange', { status: player.status });

  const pill = (label: string, icon: IconName, count: number, onPress: () => void): ReactNode => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={styles.pill}
    >
      <Ionicons name={icon} size={23} color={WHITE} />
      {count > 0 ? (
        <AppText variant="bodyStrong" style={styles.white}>
          {count}
        </AppText>
      ) : null}
    </Pressable>
  );

  return (
    <>
      <View style={styles.bar}>
        <Round label={t('common.close')} icon="close" onPress={onClose} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={post.author?.displayName}
          disabled={!post.author}
          onPress={() =>
            router.replace({ pathname: '/users/[id]', params: { id: post.author!.id } })
          }
          style={styles.author}
        >
          <AuthorAvatar author={post.author} size={30} />
          <AppText variant="bodyStrong" numberOfLines={1} style={[styles.white, styles.shrink]}>
            {post.author?.displayName ?? t('posts.anonymousAuthor')}
          </AppText>
        </Pressable>
        <Round
          label={t(sound ? 'posts.clip.mute' : 'posts.clip.unmute')}
          icon={sound ? 'volume-high' : 'volume-mute'}
          onPress={() => {
            setSound(player, !sound);
            setSoundOn(!sound);
          }}
        />
        <Round
          label={t('common.options')}
          icon="ellipsis-horizontal"
          onPress={() => setAsking('options')}
        />
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('posts.clip.playOrPause')}
        onPress={() => (player.playing ? player.pause() : player.play())}
        style={styles.stage}
      >
        <VideoView
          player={player}
          style={styles.flex}
          contentFit="contain"
          nativeControls={false}
          pointerEvents="none"
        />
        {status === 'error' ? (
          <AppText align="center" style={[styles.white, styles.over]}>
            {t('posts.clip.failed')}
          </AppText>
        ) : status === 'loading' ? (
          <ActivityIndicator color={WHITE} size="large" style={styles.over} />
        ) : !isPlaying ? (
          <Ionicons name="play" size={64} color={WHITE} style={styles.over} />
        ) : null}
      </Pressable>

      <View style={styles.pills}>
        {pill(
          t(post.likedByMe ? 'posts.unlike' : 'posts.like'),
          post.likedByMe ? 'heart' : 'heart-outline',
          post.likeCount,
          () => {
            if (!like.isPending) like.mutate(post, { onError: sayError });
          },
        )}
        {pill(t('posts.comments'), 'chatbubble-outline', post.commentCount, () =>
          router.replace(`/posts/${post.id}` as Href),
        )}
      </View>
      <Progress player={player} />

      <BottomSheet
        visible={asking === 'options'}
        title={post.author?.displayName ?? t('common.options')}
        onClose={() => setAsking(null)}
      >
        {post.isMine ? null : (
          <Button
            variant="secondary"
            icon="flag-outline"
            label={t('posts.clip.report')}
            onPress={() => setAsking('report')}
          />
        )}
        {removable && post.event ? (
          <Button
            variant="secondary"
            icon="trash-outline"
            label={t('posts.clip.remove')}
            onPress={() => setAsking('remove')}
          />
        ) : null}
      </BottomSheet>
      {asking === 'report' ? (
        <ConfirmDialog
          title={t('posts.clip.report')}
          body={t('posts.reportPostBody')}
          action={t('posts.clip.report')}
          onCancel={() => setAsking(null)}
          onConfirm={() => {
            setAsking(null);
            // No list of reasons here: whoever reviews the clip watches it.
            reportPost(post.id, 'other').then(
              () => Alert.alert(t('posts.reportedTitle'), t('posts.reportedBody')),
              sayError,
            );
          }}
        />
      ) : null}
      {asking === 'remove' && post.event ? (
        <ConfirmDialog
          title={t('posts.clip.remove')}
          body={t('posts.clip.removeBody')}
          action={t('posts.clip.remove')}
          onCancel={() => setAsking(null)}
          onConfirm={() => {
            setAsking(null);
            remove.mutate(
              { eventId: post.event!.id, clipId: post.id },
              { onSuccess: onClose, onError: sayError },
            );
          }}
        />
      ) : null}
    </>
  );
}

/** How far the clip is. On its own, so the rest of the screen is not drawn four times a second. */
function Progress({ player }: { player: ReturnType<typeof useVideoPlayer> }) {
  const { currentTime } = useEvent(player, 'timeUpdate', {
    currentTime: 0,
    currentLiveTimestamp: null,
    currentOffsetFromLive: null,
    bufferedPosition: 0,
  });
  const part = player.duration > 0 ? Math.min(1, currentTime / player.duration) : 0;
  return (
    <View style={styles.track}>
      <View style={[styles.done, { width: `${part * 100}%` }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000000' },
  flex: { flex: 1 },
  white: { color: WHITE },
  shrink: { flexShrink: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  bar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4 },
  icon: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center' },
  author: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  stage: { flex: 1 },
  over: { position: 'absolute', alignSelf: 'center', top: '46%' },
  pills: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    paddingHorizontal: 16,
    marginTop: -24,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minWidth: 46,
    minHeight: 46,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.4)',
    backgroundColor: 'rgba(20,20,26,0.85)',
  },
  track: {
    height: 3,
    marginTop: 18,
    marginHorizontal: 12,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.35)',
  },
  done: { height: 3, borderRadius: 2, backgroundColor: WHITE },
});
