import Ionicons from '@expo/vector-icons/Ionicons';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Pressable,
  StyleSheet,
  Vibration,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { errorKey } from '@/features/auth/errors';
import { clockOf } from '@/features/chat/logic';
import { type AudioLink, connectAudio, hasSound } from '@/features/voice/audio';
import { sayError } from '@/lib/say';
import { useTheme } from '@/theme/theme';
import { type Call, passFor, useAnswerCall, useCall, useEndCall } from './queries';

/** How long "Call ended" stays before the screen goes away. */
const GOODBYE_MS = 1600;
const RING = [0, 700, 1300];

const leave = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)'));

/** A call with one person, from the first ring to hanging up. */
export function CallScreen({ callId }: { callId: string }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const query = useCall(callId);
  const call = query.data;

  return (
    <View
      style={[
        styles.root,
        {
          paddingTop: insets.top + 56,
          paddingBottom: insets.bottom + 40,
          experimental_backgroundImage: `linear-gradient(to bottom, ${colors.primary}, ${colors.primaryPressed})`,
        },
      ]}
    >
      {call ? (
        <Loaded call={call} />
      ) : query.isError ? (
        <>
          <AppText color="textOnPrimary" align="center">
            {t(errorKey(query.error))}
          </AppText>
          <Button variant="secondary" label={t('common.back')} onPress={leave} />
        </>
      ) : (
        <ActivityIndicator color={colors.textOnPrimary} />
      )}
    </View>
  );
}

function Loaded({ call }: { call: Call }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const client = useQueryClient();
  const answer = useAnswerCall();
  const end = useEndCall();
  const [muted, setMuted] = useState(false);
  const [hungUp, setHungUp] = useState(false);
  const ringing = call.status === 'RINGING' && !hungUp;
  const active = call.status === 'ACTIVE' && !hungUp;
  const incoming = ringing && !call.isMine;
  const over = !ringing && !active;
  const waiting = incoming ? 'incoming' : 'outgoing';
  const state = hungUp ? 'ENDED' : over ? call.status : waiting;

  // The phone's back button would leave a call running that nobody can see. A ringing one may wait.
  useEffect(() => {
    if (over || incoming) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => back.remove();
  }, [over, incoming]);

  useEffect(() => {
    if (!incoming) return;
    Vibration.vibrate(RING, true);
    return () => Vibration.cancel();
  }, [incoming]);

  useEffect(() => {
    if (!over) return;
    const timer = setTimeout(leave, GOODBYE_MS);
    return () => clearTimeout(timer);
  }, [over]);

  useCallSound(active ? call.id : null, muted);

  function hangUp() {
    setHungUp(true);
    end.mutate(call.id);
  }

  return (
    <>
      <View style={styles.person}>
        <Avatar uri={call.other.photoUrl} name={call.other.displayName} size={132} />
        <AppText variant="display" color="textOnPrimary" align="center">
          {call.other.displayName}
        </AppText>
        {active ? (
          <Clock />
        ) : (
          <AppText color="textOnPrimary" accessibilityLiveRegion="polite">
            {t(`calls.state.${state}`)}
          </AppText>
        )}
        {active && !hasSound ? (
          <AppText variant="caption" color="textOnPrimary" align="center">
            {t('calls.noSound')}
          </AppText>
        ) : null}
      </View>

      <View style={styles.buttons}>
        {active ? (
          <Round
            icon={muted ? 'mic-off' : 'mic'}
            label={t(muted ? 'voice.unmute' : 'voice.mute')}
            ground={muted ? colors.textOnPrimary : 'rgba(255,255,255,0.22)'}
            ink={muted ? colors.primary : colors.textOnPrimary}
            onPress={() => setMuted((on) => !on)}
          />
        ) : null}
        {over ? null : (
          <Round
            icon="call"
            turned
            label={t(incoming ? 'calls.decline' : 'calls.hangUp')}
            ground={colors.danger}
            ink={colors.textOnPrimary}
            onPress={hangUp}
          />
        )}
        {incoming ? (
          <Round
            icon="call"
            label={t('calls.answer')}
            ground={colors.success}
            ink={colors.textOnPrimary}
            busy={answer.isPending}
            onPress={() =>
              answer.mutate(call.id, {
                onError: (e) => {
                  sayError(e);
                  void client.invalidateQueries({ queryKey: ['calls'] });
                },
              })
            }
          />
        ) : null}
      </View>
    </>
  );
}

/** Keeps the line open while the call runs. */
function useCallSound(callId: string | null, muted: boolean) {
  const client = useQueryClient();
  const [link, setLink] = useState<AudioLink | null>(null);

  useEffect(() => {
    if (!callId) return;
    let open: AudioLink | null = null;
    let closed = false;
    void connectAudio(passFor(client, callId))
      .then((made) => {
        if (closed) return made.close();
        open = made;
        setLink(made);
      })
      .catch(() => undefined);
    return () => {
      closed = true;
      open?.close();
      setLink(null);
    };
  }, [client, callId]);

  useEffect(() => link?.setMuted(muted), [link, muted]);
}

/** Counts from when this phone saw the call begin: the clocks of phone and server may differ. */
function Clock() {
  const [since] = useState(() => Date.now());
  const [now, setNow] = useState(since);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <AppText variant="heading" color="textOnPrimary">
      {clockOf(now - since)}
    </AppText>
  );
}

function Round({
  icon,
  label,
  ground,
  ink,
  onPress,
  turned = false,
  busy = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  ground: string;
  ink: string;
  onPress: () => void;
  /** The receiver lying down: hang up. */
  turned?: boolean;
  busy?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy }}
      disabled={busy}
      onPress={onPress}
      style={styles.action}
    >
      <View style={[styles.round, { backgroundColor: ground, opacity: busy ? 0.6 : 1 }]}>
        <Ionicons name={icon} size={30} color={ink} style={turned ? styles.turned : null} />
      </View>
      <AppText variant="caption" color="textOnPrimary">
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'space-between', paddingHorizontal: 24, gap: 24 },
  person: { alignItems: 'center', gap: 14 },
  buttons: { flexDirection: 'row', justifyContent: 'center', gap: 48, minHeight: 100 },
  action: { alignItems: 'center', gap: 8 },
  round: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  turned: { transform: [{ rotate: '135deg' }] },
});
