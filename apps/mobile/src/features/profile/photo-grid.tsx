import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Notice } from '@/components/ui/Notice';
import { errorKey } from '@/features/auth/errors';
import { useTheme } from '@/theme/theme';
import { type Me, useRemovePhoto, useSetMainPhoto, useUploadPhoto } from './queries';

const SLOTS = 6;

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
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.85,
      allowsEditing: true,
      aspect: [1, 1],
    });
    const asset = result.assets?.[0];
    if (result.canceled || !asset) return;
    try {
      // Some pickers do not report the size; measure it so the server can enforce its limit up front.
      const sizeBytes = asset.fileSize ?? (await (await fetch(asset.uri)).blob()).size;
      await upload.mutateAsync({
        uri: asset.uri,
        name: asset.fileName ?? 'photo.jpg',
        mimeType: asset.mimeType ?? 'image/jpeg',
        sizeBytes,
      });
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
        {Array.from({ length: SLOTS }, (_, slot) => {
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
                {
                  borderRadius: radius.lg,
                  borderColor: colors.border,
                  backgroundColor: colors.surface,
                },
              ]}
            >
              {photo ? (
                <>
                  <Image
                    source={{ uri: photo.url }}
                    style={StyleSheet.absoluteFill}
                    contentFit="cover"
                    transition={150}
                  />
                  {photo.isMain ? (
                    <View style={[styles.badge, { backgroundColor: colors.primary }]}>
                      <AppText variant="label" color="textOnPrimary">
                        {t('photos.main')}
                      </AppText>
                    </View>
                  ) : null}
                </>
              ) : (
                <View style={styles.empty}>
                  <Ionicons name="add-circle-outline" size={30} color={colors.primary} />
                  <AppText variant="caption" color="textSecondary">
                    {t('photos.addShort')}
                  </AppText>
                </View>
              )}
            </Pressable>
          );
        })}
      </View>
      {busy ? <ActivityIndicator color={colors.primary} /> : null}
      <AppText variant="caption" color="textSecondary">
        {t('photos.count', { count: photos.length, max: SLOTS })}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  slot: { width: '31.3%', aspectRatio: 1, borderWidth: 1, overflow: 'hidden' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  badge: {
    position: 'absolute',
    top: 6,
    start: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
});
