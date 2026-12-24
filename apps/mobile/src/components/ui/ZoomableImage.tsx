import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/theme/theme';
import { mediaSource } from '@/lib/media';
import { usePictureShape } from '@/lib/picture-shape';
import { AppModal } from './AppModal';

interface ZoomableImageProps {
  uri: string;
  /** Width divided by height of the preview. Left out: the picture's own shape. */
  aspectRatio?: number;
  /** Off for a picture that runs to the edges of the screen. */
  rounded?: boolean;
}

/** A picture in a post or comment, which opens full screen when tapped. */
export function ZoomableImage({ uri, aspectRatio, rounded = true }: ZoomableImageProps) {
  const { colors, radius, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const shape = usePictureShape(uri, 4 / 3);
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
            aspectRatio: aspectRatio ?? shape.ratio,
            borderRadius: rounded ? radius.md : 0,
            backgroundColor: colors.surfaceMuted,
          }}
          contentFit="cover"
          transition={150}
          onLoad={aspectRatio ? undefined : shape.onLoad}
        />
      </Pressable>
      {open ? (
        <AppModal visible animationType="fade" onRequestClose={() => setOpen(false)}>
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
        </AppModal>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  full: { flex: 1, backgroundColor: '#000000' },
  close: { position: 'absolute', end: 16, alignItems: 'center', justifyContent: 'center' },
});
