import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/theme/theme';
import { mediaSource } from '@/lib/media';

interface ZoomableImageProps {
  uri: string;
  /** Width divided by height of the preview. */
  aspectRatio?: number;
}

/** A picture in a post or comment: a cropped preview that opens whole, full screen, when tapped. */
export function ZoomableImage({ uri, aspectRatio = 4 / 3 }: ZoomableImageProps) {
  const { colors, radius, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const size = layout.minTouchTarget;

  return (
    <>
      <Pressable
        accessibilityRole="imagebutton"
        accessibilityLabel={t('common.openPicture')}
        onPress={() => setOpen(true)}
      >
        <Image
          source={mediaSource(uri)}
          style={{
            width: '100%',
            aspectRatio,
            borderRadius: radius.md,
            backgroundColor: colors.surfaceMuted,
          }}
          contentFit="cover"
          transition={150}
        />
      </Pressable>
      {open ? (
        <Modal visible animationType="fade" onRequestClose={() => setOpen(false)}>
          <Image source={mediaSource(uri)} style={styles.full} contentFit="contain" />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            onPress={() => setOpen(false)}
            style={[
              styles.close,
              {
                top: insets.top + 8,
                width: size,
                height: size,
                borderRadius: size / 2,
                backgroundColor: colors.overlay,
              },
            ]}
          >
            <Ionicons name="close" size={26} color="#FFFFFF" />
          </Pressable>
        </Modal>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  full: { flex: 1, backgroundColor: '#000000' },
  close: { position: 'absolute', end: 16, alignItems: 'center', justifyContent: 'center' },
});
