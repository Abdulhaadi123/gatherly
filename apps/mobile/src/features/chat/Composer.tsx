import { Ionicons } from '@expo/vector-icons';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from 'expo-audio';
import { requestCameraPermissionsAsync } from 'expo-image-picker';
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
import { ChoiceSheet } from '@/components/ui/ChoiceSheet';
import { errorKey } from '@/features/auth/errors';
import { pickPhoto } from '@/features/profile/pick-photo';
import { readLocalFile } from '@/features/profile/upload';
import { useTheme } from '@/theme/theme';
import { live } from './live';
import { clockOf, MAX_VOICE_MS, newClientId } from './logic';
import { PollSheet } from './PollSheet';
import { type Message, type Outgoing, useSendMessage } from './queries';

interface ComposerProps {
  chatId: string;
  replyTo: Message | null;
  onDone: () => void;
}

const ATTACHMENTS = ['photo', 'camera', 'poll'] as const;

/** The bar at the bottom: picture, poll, words, and a voice note when the box is empty. */
export function Composer({ chatId, replyTo, onDone }: ComposerProps) {
  const { colors, radius, fontFamily } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const send = useSendMessage(chatId);
  const [body, setBody] = useState('');
  const [poll, setPoll] = useState(false);
  const [menu, setMenu] = useState(false);
  const [since, setSince] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const typedAt = useRef(0);
  const recording = since !== null;
  const words = body.trim();
  const fail = (e: unknown) => Alert.alert(t(errorKey(e)));

  useEffect(() => {
    if (since === null) return;
    const timer = setInterval(() => setElapsed(Date.now() - since), 500);
    return () => clearInterval(timer);
  }, [since]);

  function type(value: string) {
    setBody(value);
    const now = Date.now();
    if (value && now - typedAt.current > 2500) {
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
          fail(e);
        },
      },
    );
  }

  async function choosePicture(source: 'library' | 'camera') {
    try {
      if (source === 'camera' && !(await requestCameraPermissionsAsync()).granted)
        return Alert.alert(t('chat.cameraNeeded'));
      const picture = await pickPhoto(null, source);
      if (picture)
        send.mutate(
          { kind: 'IMAGE', picture, replyToId: replyTo?.id },
          { onSuccess: onDone, onError: fail },
        );
    } catch (e) {
      fail(e);
    }
  }

  /** A note cannot be said twice the same way, so a failed send keeps it and offers another try. */
  function sendVoice(note: Extract<Outgoing, { kind: 'VOICE' }>) {
    send.mutate(note, {
      onError: (e) =>
        Alert.alert(t(errorKey(e)), undefined, [
          { text: t('common.cancel'), style: 'cancel' },
          { text: t('common.retry'), onPress: () => sendVoice(note) },
        ]),
    });
  }

  async function record() {
    const allowed = await requestRecordingPermissionsAsync();
    if (!allowed.granted) return Alert.alert(t('chat.micNeeded'));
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

  return (
    <View
      style={[
        styles.box,
        {
          borderTopColor: colors.border,
          backgroundColor: colors.surface,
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
          <RoundButton name="add" label={t('chat.attach')} onPress={() => setMenu(true)} />
          <TextInput
            value={body}
            onChangeText={type}
            multiline
            maxLength={4000}
            placeholder={t('chat.placeholder')}
            placeholderTextColor={colors.textSecondary}
            accessibilityLabel={t('chat.placeholder')}
            style={[
              styles.input,
              {
                color: colors.text,
                fontFamily: fontFamily.regular,
                backgroundColor: colors.background,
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
              onPress={() => void record().catch(fail)}
              filled
            />
          )}
        </View>
      )}
      <ChoiceSheet
        visible={menu}
        title={t('chat.attach')}
        options={ATTACHMENTS.map((key) => ({ id: key, label: t(`chat.attachments.${key}`) }))}
        selected={[]}
        onChange={([key]) => {
          if (key === 'photo') void choosePicture('library');
          if (key === 'camera') void choosePicture('camera');
          if (key === 'poll') setPoll(true);
        }}
        onClose={() => setMenu(false)}
      />
      <PollSheet
        visible={poll}
        onClose={() => setPoll(false)}
        onSubmit={(question, options, allowMultiple) => {
          setPoll(false);
          send.mutate({ kind: 'POLL', body: question, options, allowMultiple }, { onError: fail });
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
}: {
  name: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  filled?: boolean;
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
        filled
          ? { backgroundColor: colors.primary }
          : [styles.outlined, { borderColor: colors.border }],
      ]}
    >
      <Ionicons
        name={name}
        size={21}
        color={filled ? colors.textOnPrimary : colors.text}
        style={name === 'send' && I18nManager.isRTL ? styles.mirrored : null}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 10, paddingTop: 8, gap: 6 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  icon: { alignItems: 'center', justifyContent: 'center' },
  outlined: { borderWidth: 1 },
  mirrored: { transform: [{ scaleX: -1 }] },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
  },
});
