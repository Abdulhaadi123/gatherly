import Ionicons from '@expo/vector-icons/Ionicons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { type Href, router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  AppState,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Notice } from '@/components/ui/Notice';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { errorKey } from '@/features/auth/errors';
import { type FaceMove, followMoves } from '@/features/trust/face-moves';
import { startFaceCheck, useSendFaceCheck } from '@/features/trust/queries';
import { useTheme } from '@/theme/theme';

/** The preview works like a mirror, so the arrow points to the side the person turns to. */
const MOVE_ICON = {
  front: 'eye-outline',
  left: 'arrow-back',
  right: 'arrow-forward',
} as const satisfies Record<FaceMove, keyof typeof Ionicons.glyphMap>;

const leave = () => (router.canGoBack() ? router.back() : router.replace('/verify' as Href));
const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Ten seconds in front of the camera: a few prompts, one picture each, then back to "Verify". */
export default function FaceCheckScreen() {
  const { colors, layout, radius } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const camera = useRef<CameraView>(null);
  const gone = useRef(false);
  const [permission, askPermission, readPermission] = useCameraPermissions();
  const [ready, setReady] = useState(false);
  const [moves, setMoves] = useState<readonly FaceMove[]>([]);
  const [at, setAt] = useState<number | null>(null);
  const [starting, setStarting] = useState(false);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const send = useSendFaceCheck();

  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
    };
  }, []);

  // They may come back from the phone's settings, where they just allowed the camera.
  useEffect(() => {
    const back = AppState.addEventListener('change', (state) => {
      if (state === 'active') void readPermission();
    });
    return () => back.remove();
  }, [readPermission]);

  async function start() {
    setError(null);
    setStarting(true);
    try {
      const check = await startFaceCheck();
      setMoves(check.moves);
      const pictures = await followMoves(check.moves, {
        prompt: (index) => {
          setAt(index);
          AccessibilityInfo.announceForAccessibility(
            t(`faceCheck.moves.${check.moves[index] ?? 'front'}`),
          );
        },
        wait: pause,
        shoot: async () => {
          const taken = await camera.current?.takePictureAsync({
            quality: 0.8,
            shutterSound: false,
          });
          if (!taken) throw new Error('The camera is closed.');
          return taken;
        },
        stopped: () => gone.current,
      });
      if (!pictures) return;
      setAt(null);
      await send.mutateAsync({ check, pictures });
      if (!gone.current) leave();
    } catch (e) {
      if (!gone.current) setError(errorKey(e));
    } finally {
      if (!gone.current) {
        setAt(null);
        setStarting(false);
      }
    }
  }

  const allowed = permission?.granted ?? false;
  const move = at === null ? null : moves[at];

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={[
        styles.page,
        { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 16 },
      ]}
    >
      <AppText variant="display" accessibilityRole="header">
        {t('faceCheck.runTitle')}
      </AppText>
      <AppText color="textSecondary">{t('faceCheck.runHint')}</AppText>

      {allowed ? (
        <View style={[styles.frame, { borderColor: move ? colors.primary : colors.border }]}>
          <CameraView
            ref={camera}
            style={StyleSheet.absoluteFill}
            facing="front"
            // The server has to know which side is which.
            mirror={false}
            animateShutter={false}
            onCameraReady={() => setReady(true)}
            onMountError={() => setError('faceCheck.cameraBroken')}
          />
        </View>
      ) : (
        <Button
          label={t(
            permission?.canAskAgain === false ? 'faceCheck.openSettings' : 'faceCheck.allowCamera',
          )}
          onPress={() =>
            void (permission?.canAskAgain === false ? Linking.openSettings() : askPermission())
          }
        />
      )}

      <View style={styles.prompt} accessibilityLiveRegion="polite">
        {move ? <Ionicons name={MOVE_ICON[move]} size={24} color={colors.primary} /> : null}
        <AppText variant="heading" align="center">
          {send.isPending
            ? t('faceCheck.sending')
            : t(move ? `faceCheck.moves.${move}` : 'faceCheck.inside')}
        </AppText>
      </View>
      {at !== null ? <ProgressBar value={at + 1} max={moves.length} /> : null}
      {error ? <Notice tone="error" message={t(error)} /> : null}

      {!starting ? (
        <>
          <AppText color="textSecondary">{t('faceCheck.consent')}</AppText>
          <Pressable
            accessibilityRole="button"
            onPress={() => setReading(true)}
            style={[styles.link, { minHeight: layout.minTouchTarget }]}
          >
            <AppText color="primary" align="center">
              {t('faceCheck.details')}
            </AppText>
          </Pressable>
        </>
      ) : null}
      {at === null ? (
        <Button
          label={t('faceCheck.agree')}
          disabled={!allowed || !ready}
          loading={starting}
          onPress={() => void start()}
        />
      ) : null}
      <Pressable
        accessibilityRole="button"
        onPress={leave}
        style={[styles.link, { minHeight: layout.minTouchTarget, borderRadius: radius.md }]}
      >
        <AppText color="textSecondary" align="center">
          {t('common.cancel')}
        </AppText>
      </Pressable>

      {reading ? (
        <Dialog
          title={t('faceCheck.privacyTitle')}
          body={t('faceCheck.privacyBody')}
          onClose={() => setReading(false)}
        >
          <Button label={t('common.close')} onPress={() => setReading(false)} />
        </Dialog>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { gap: 14, paddingHorizontal: 24 },
  frame: {
    alignSelf: 'center',
    width: '76%',
    aspectRatio: 0.8,
    borderRadius: 999,
    borderWidth: 4,
    overflow: 'hidden',
  },
  prompt: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 34,
  },
  link: { justifyContent: 'center' },
});
