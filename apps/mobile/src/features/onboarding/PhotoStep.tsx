import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Notice } from '@/components/ui/Notice';
import { errorKey } from '@/features/auth/errors';
import { pickPhoto } from '@/features/profile/pick-photo';
import { type Me, useRemovePhoto, useUploadPhoto } from '@/features/profile/queries';
import { useTheme } from '@/theme/theme';
import { mediaSource } from '@/lib/media';

interface PhotoStepProps {
  photos: Me['photos'];
  /** i18n key of what is wrong with this step, or null. */
  error: string | null;
}

/** Step 5: one clear photo of the person (required). More photos can be added later from the profile. */
export function PhotoStep({ photos, error }: PhotoStepProps) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const upload = useUploadPhoto();
  const remove = useRemovePhoto();
  const [problem, setProblem] = useState<string | null>(null);
  const busy = upload.isPending || remove.isPending;
  const current = photos.find((p) => p.isMain) ?? photos[0];

  async function choose() {
    setProblem(null);
    try {
      const file = await pickPhoto();
      if (!file) return;
      await upload.mutateAsync(file);
      // The new picture goes in first, so a failed upload never leaves the person with none. Removing the old
      // main photo makes the next one the main photo.
      if (current) await remove.mutateAsync(current.id);
    } catch (e) {
      if (__DEV__) console.warn('[onboarding] photo upload failed:', e);
      setProblem(errorKey(e));
    }
  }

  return (
    <>
      <AppText variant="display" accessibilityRole="header">
        {t('onboarding.photoTitle')}
      </AppText>
      <AppText variant="body" color="textSecondary">
        {t('onboarding.photoSubtitle')}
      </AppText>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={current ? t('onboarding.changePhoto') : t('onboarding.addPhoto')}
        disabled={busy}
        onPress={() => void choose()}
        style={[
          styles.area,
          {
            borderRadius: radius.lg,
            borderColor: error ? colors.danger : colors.border,
            backgroundColor: colors.surface,
          },
        ]}
      >
        {current ? (
          <>
            <Image
              source={mediaSource(current.url)}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              transition={150}
            />
            <View
              style={[
                styles.change,
                { backgroundColor: colors.overlay, borderRadius: radius.pill },
              ]}
            >
              <Ionicons name="camera-outline" size={18} color={colors.textOnPrimary} />
              <AppText variant="bodyStrong" color="textOnPrimary">
                {t('onboarding.changePhoto')}
              </AppText>
            </View>
          </>
        ) : (
          <View style={styles.empty}>
            <View style={[styles.plus, { backgroundColor: colors.primarySoft }]}>
              <Ionicons name="add" size={30} color={colors.primary} />
            </View>
            <AppText variant="heading" align="center">
              {t('onboarding.addPhoto')}
            </AppText>
            <AppText variant="caption" color="textSecondary" align="center">
              {t('onboarding.addPhotoHint')}
            </AppText>
          </View>
        )}
        {busy ? (
          <View style={[StyleSheet.absoluteFill, styles.busy, { backgroundColor: colors.overlay }]}>
            <ActivityIndicator color={colors.textOnPrimary} />
          </View>
        ) : null}
      </Pressable>

      <View
        style={[styles.tag, { backgroundColor: colors.primarySoft, borderRadius: radius.pill }]}
      >
        <AppText variant="label" color="primary">
          {t('onboarding.required')}
        </AppText>
      </View>
      {error ? <Notice tone="error" message={t(error)} /> : null}
      {problem ? <Notice tone="error" message={t(problem)} /> : null}
      <AppText variant="caption" color="textSecondary">
        {t('onboarding.photoMore')}
      </AppText>
    </>
  );
}

const styles = StyleSheet.create({
  area: {
    aspectRatio: 1,
    borderWidth: 1,
    borderStyle: 'dashed',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: { alignItems: 'center', gap: 8, paddingHorizontal: 24 },
  plus: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  change: {
    position: 'absolute',
    bottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  busy: { alignItems: 'center', justifyContent: 'center' },
  tag: { alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 6 },
});
