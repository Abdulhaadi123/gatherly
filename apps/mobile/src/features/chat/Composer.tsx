import Ionicons from '@expo/vector-icons/Ionicons';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from 'expo-audio';
import { requestCameraPermissionsAsync } from 'expo-image-picker';
import { type Href, router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  I18nManager,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Chip } from '@/components/ui/Chip';
import { errorKey } from '@/features/auth/errors';
import { GamesSheet } from '@/features/games/GamesSheet';
import { GifSheet } from '@/features/gifs/GifSheet';
import { useGifsAvailable } from '@/features/gifs/queries';
import { pickPhoto } from '@/features/media/pick-photo';
import { pickVideo } from '@/features/media/pick-video';
import { readLocalFile } from '@/features/media/upload';
import { say, sayError } from '@/lib/say';
import { useTheme } from '@/theme/theme';
import { AttachStrip, type Attachment } from './AttachStrip';
import { live } from './live';
import { anotherOf, clockOf, MAX_VOICE_MS, newClientId } from './logic';
import { PollSheet } from './PollSheet';
import { type ChatDetail, type Message, type Outgoing, useSendMessage } from './queries';

interface ComposerProps {
  chat: ChatDetail;
  /** Nobody has said anything yet. */
  quiet: boolean;
  replyTo: Message | null;
  /** Goes to the voice room of a Lounge. */
  onVoice: () => void;
  onDone: () => void;
}

type AttachKey =
  'plan' | 'starter' | 'game' | 'camera' | 'photo' | 'video' | 'gif' | 'poll' | 'voice';
/** Something to begin with, where nobody has yet. */
const OPENERS = ['in', 'who'] as const;

/** The bar at the bottom: "+" with its strip, words, and a voice note when the box is empty. */
export function Composer({ chat, quiet, replyTo, onVoice, onDone }: ComposerProps) {
  const { colors, radius, fontFamily } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const chatId = chat.conversationId;
  const lounge = chat.kind === 'circle';
  const direct = chat.kind === 'direct';
  const send = useSendMessage(chatId);
  const [body, setBody] = useState('');
  const [poll, setPoll] = useState(false);
  const [menu, setMenu] = useState(false);
  const [games, setGames] = useState(false);
  const [gifs, setGifs] = useState(false);
  const gifsAvailable = useGifsAvailable();
  const [since, setSince] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const typedAt = useRef(0);
  const recording = since !== null;
  const words = body.trim();

  useEffect(() => {
    if (since === null) return;
    const timer = setInterval(() => setElapsed(Date.now() - since), 500);
    return () => clearInterval(timer);
  }, [since]);

  function type(value: string) {
    setBody(value);
    const now = Date.now();
    // In a Lounge somebody is always typing: there it is not shown.
    if (value && !lounge && now - typedAt.current > 2500) {
      typedAt.current = now;
      live.typing(chatId);
    }
  }

  function sendText() {
    if (!words) return;
    setBody('');
    send.mutate(
      { kind: 'TEXT', body: words, replyToId: replyTo?.id },
      {
        onSuccess: onDone,
        onError: (e) => {
          setBody(words);
          sayError(e);
        },
      },
    );
  }

  async function choosePicture(source: 'library' | 'camera') {
    try {
      if (source === 'camera' && !(await requestCameraPermissionsAsync()).granted)
        return say(t('chat.cameraNeeded'));
      const picture = await pickPhoto(null, source);
      if (picture)
        send.mutate(
          { kind: 'IMAGE', picture, replyToId: replyTo?.id },
          { onSuccess: onDone, onError: sayError },
        );
    } catch (e) {
      sayError(e);
    }
  }

  async function chooseVideo() {
    try {
      const video = await pickVideo();
      if (video)
        send.mutate(
          { kind: 'VIDEO', video, replyToId: replyTo?.id },
          { onSuccess: onDone, onError: sayError },
        );
    } catch (e) {
      sayError(e);
    }
  }

  /** A question to begin with, another one each time. It can be changed before it is sent. */
  function suggest() {
    const starters = t('chat.starters', { returnObjects: true }) as unknown as string[];
    setBody(anotherOf(starters, body));
  }

  /** A note cannot be said twice the same way, so a failed send keeps it and offers another try. */
  function sendVoice(note: Extract<Outgoing, { kind: 'VOICE' }>) {
    send.mutate(note, {
      onError: (e) =>
        Alert.alert('', t(errorKey(e)), [
          { text: t('common.cancel'), style: 'cancel' },
          { text: t('common.retry'), onPress: () => sendVoice(note) },
        ]),
    });
  }

  async function record() {
    const allowed = await requestRecordingPermissionsAsync();
    if (!allowed.granted) return say(t('chat.micNeeded'));
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    recorder.record({ forDuration: MAX_VOICE_MS / 1000 });
    setElapsed(0);
    setSince(Date.now());
  }

  async function finish(keep: boolean) {
    const length = since === null ? 0 : Date.now() - since;
    setSince(null);
    await recorder.stop();
    await setAudioModeAsync({ allowsRecording: false });
    const uri = recorder.uri;
    if (!keep || !uri || length < 700) return;
    const sizeBytes = (await readLocalFile(uri)).size;
    sendVoice({
      kind: 'VOICE',
      recording: { uri, name: 'voice.m4a', mimeType: 'audio/mp4', sizeBytes },
      durationMs: Math.min(length, MAX_VOICE_MS),
      // Fixed here, so trying again can never post the same note twice.
      clientId: newClientId(),
    });
  }

  const attach = (icon: Attachment['icon'], key: AttachKey, run: () => void): Attachment => ({
    icon,
    label: t(`chat.attachments.${key}`),
    onPress: () => {
      setMenu(false);
      run();
    },
  });
  const plan = attach('calendar-outline', 'plan', () =>
    router.push(`/plans/new?friends=1&with=${chat.refId}` as Href),
  );
  const starter = attach('dice-outline', 'starter', suggest);
  const game = attach('game-controller-outline', 'game', () => setGames(true));
  const camera = attach('camera-outline', 'camera', () => void choosePicture('camera'));
  const photo = attach('image-outline', 'photo', () => void choosePicture('library'));
  const video = attach('videocam-outline', 'video', () => void chooseVideo());
  const gif = gifsAvailable ? [attach('happy-outline', 'gif', () => setGifs(true))] : [];
  const ask = attach('stats-chart-outline', 'poll', () => setPoll(true));
  const voice = attach('headset-outline', 'voice', onVoice);
  const attachments = direct
    ? [plan, starter, game, camera, photo, video, ...gif]
    : lounge
      ? [photo, camera, ...gif, ask, voice, game]
      : [photo, camera, video, ...gif, ask, game];
  const placeholder = direct ? t('chat.placeholder') : t('chat.writeTo', { name: chat.title });

  return (
    <View
      style={[
        styles.box,
        {
          backgroundColor: colors.background,
          paddingBottom: insets.bottom + 8,
        },
      ]}
    >
      {replyTo ? (
        <View style={styles.line}>
          <AppText variant="caption" color="textSecondary" numberOfLines={1} style={styles.flex}>
            {t('posts.replyingTo', { name: replyTo.sender?.displayName ?? t('chat.someone') })}
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('posts.cancelReply')}
            onPress={onDone}
            hitSlop={10}
          >
            <Ionicons name="close" size={18} color={colors.textSecondary} />
          </Pressable>
        </View>
      ) : null}
      {menu && !recording ? <AttachStrip items={attachments} /> : null}
      {quiet && !direct && !menu && !words && !recording ? (
        <View style={styles.openers}>
          {OPENERS.map((key) => (
            <Chip
              key={key}
              label={t(`chat.openers.${key}`)}
              onPress={() => setBody(t(`chat.openers.${key}`))}
            />
          ))}
        </View>
      ) : null}
      {send.isPending ? <ActivityIndicator color={colors.primary} /> : null}
      {recording ? (
        <View style={styles.row}>
          <RoundButton
            name="trash-outline"
            label={t('chat.discard')}
            onPress={() => void finish(false)}
          />
          <AppText variant="bodyStrong" color="danger" style={styles.flex} align="center">
            ● {clockOf(elapsed)}
          </AppText>
          <RoundButton
            name="send"
            label={t('chat.send')}
            onPress={() => void finish(true)}
            filled
          />
        </View>
      ) : (
        <View style={styles.row}>
          <RoundButton
            name={menu ? 'close' : 'add'}
            label={t(menu ? 'common.close' : 'chat.attach')}
            onPress={() => setMenu(!menu)}
            soft={lounge}
            tinted={lounge}
          />
          <TextInput
            value={body}
            onChangeText={type}
            multiline
            maxLength={4000}
            placeholder={placeholder}
            placeholderTextColor={colors.textSecondary}
            accessibilityLabel={placeholder}
            style={[
              styles.input,
              {
                color: colors.text,
                fontFamily: fontFamily.regular,
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderRadius: radius.lg,
                textAlign: I18nManager.isRTL ? 'right' : 'left',
              },
            ]}
          />
          {words ? (
            <RoundButton name="send" label={t('chat.send')} onPress={sendText} filled />
          ) : (
            <RoundButton
              name="mic-outline"
              label={t('chat.record')}
              onPress={() => void record().catch(sayError)}
              tinted={lounge}
            />
          )}
        </View>
      )}
      {games ? (
        <GamesSheet chatId={chatId} direct={direct} onClose={() => setGames(false)} />
      ) : null}
      {gifs ? (
        <GifSheet
          onClose={() => setGifs(false)}
          onPick={(gif) => {
            setGifs(false);
            send.mutate(
              { kind: 'GIF', gifUrl: gif.url, replyToId: replyTo?.id },
              { onSuccess: onDone, onError: sayError },
            );
          }}
        />
      ) : null}
      <PollSheet
        visible={poll}
        onClose={() => setPoll(false)}
        onSubmit={(question, options, allowMultiple) => {
          setPoll(false);
          send.mutate(
            { kind: 'POLL', body: question, options, allowMultiple },
            { onError: sayError },
          );
        }}
      />
    </View>
  );
}

function RoundButton({
  name,
  label,
  onPress,
  filled = false,
  soft = false,
  tinted = false,
}: {
  name: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  filled?: boolean;
  /** On a sand-coloured ground. */
  soft?: boolean;
  /** Drawn in purple. */
  tinted?: boolean;
}) {
  const { colors, layout } = useTheme();
  const size = layout.minTouchTarget;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[
        styles.icon,
        { width: size, height: size, borderRadius: size / 2 },
        filled ? { backgroundColor: colors.primary } : null,
        soft ? { backgroundColor: colors.surfaceMuted } : null,
      ]}
    >
      <Ionicons
        name={name}
        size={filled ? 21 : 25}
        color={filled ? colors.textOnPrimary : tinted ? colors.primary : colors.text}
        style={name === 'send' && I18nManager.isRTL ? styles.mirrored : null}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { paddingHorizontal: 10, paddingTop: 8, gap: 6 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  icon: { alignItems: 'center', justifyContent: 'center' },
  openers: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 4 },
  mirrored: { transform: [{ scaleX: -1 }] },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 15,
  },
});
