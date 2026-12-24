import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Notice } from '@/components/ui/Notice';
import { errorKey } from '@/features/auth/errors';
import { useTheme } from '@/theme/theme';
import { mediaSource } from '@/lib/media';
import { pickPhoto } from '@/features/media/pick-photo';
import { PHOTO_SLOTS, PhotoIdea } from './PhotoIdea';
import { type Me, useRemovePhoto, useSetMainPhoto, useUploadPhoto } from './queries';

/** Six photo slots. Picking uploads straight to storage; tapping a photo offers "make main" and "remove". */
export function PhotoGrid({ photos }: { photos: Me['photos'] }) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  const upload = useUploadPhoto();
  const setMain = useSetMainPhoto();
  const remove = useRemovePhoto();
  const [error, setError] = useState<string | null>(null);
  const busy = upload.isPending || setMain.isPending || remove.isPending;

  async function pick() {
    setError(null);
    try {
      const file = await pickPhoto();
      if (file) await upload.mutateAsync(file);
    } catch (e) {
      setError(errorKey(e));
    }
  }

  function options(photo: Me['photos'][number]) {
    const actions = [
      ...(photo.isMain
        ? []
        : [
            {
              text: t('photos.makeMain'),
              onPress: () => setMain.mutate(photo.id, { onError: (e) => setError(errorKey(e)) }),
            },
          ]),
      {
        text: t('photos.remove'),
        style: 'destructive' as const,
        onPress: () => remove.mutate(photo.id, { onError: (e) => setError(errorKey(e)) }),
      },
      { text: t('common.cancel'), style: 'cancel' as const },
    ];
    Alert.alert(t('photos.options'), undefined, actions);
  }

  return (
    <View style={styles.wrap}>
      {error ? <Notice tone="error" message={t(error)} /> : null}
      <View style={styles.grid}>
        {Array.from({ length: PHOTO_SLOTS }, (_, slot) => {
          const photo = photos[slot];
          return (
            <Pressable
              key={photo?.id ?? `empty-${slot}`}
              accessibilityRole="button"
              accessibilityLabel={photo ? t('photos.options') : t('photos.add')}
              disabled={busy}
              onPress={() => (photo ? options(photo) : void pick())}
              style={[
                styles.slot,
                { borderRadius: radius.lg },
                photo
                  ? null
                  : {
                      borderWidth: 1,
                      borderStyle: 'dashed',
                      borderColor: colors.primary,
                      backgroundColor: colors.primarySoft,
                    },
              ]}
            >
              {photo ? (
                <>
                  <Image
                    source={mediaSource(photo.url)}
                    style={StyleSheet.absoluteFill}
                    contentFit="cover"
                    transition={150}
                  />
                  {photo.isMain ? (
                    <>
                      <View style={[styles.badge, { backgroundColor: colors.primary }]}>
                        <AppText variant="label" color="textOnPrimary">
                          {t('photos.main')}
                        </AppText>
                      </View>
                      <View style={[styles.camera, { backgroundColor: colors.overlay }]}>
                        <Ionicons name="camera" size={14} color={colors.textOnPrimary} />
                      </View>
                    </>
                  ) : null}
                </>
              ) : (
                <View style={styles.empty}>
                  <View style={[styles.plus, { backgroundColor: colors.primary }]}>
                    <Ionicons name="add" size={18} color={colors.textOnPrimary} />
                  </View>
                  <AppText variant="caption" color="primary">
                    {t('photos.addShort')}
                  </AppText>
                </View>
              )}
            </Pressable>
          );
        })}
      </View>
      {busy ? <ActivityIndicator color={colors.primary} /> : null}
      <PhotoIdea count={photos.length} busy={busy} onAdd={() => void pick()} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slot: { width: '31.6%', aspectRatio: 0.8, overflow: 'hidden' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6 },
  plus: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: 6,
    start: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  camera: {
    position: 'absolute',
    bottom: 6,
    end: 6,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
