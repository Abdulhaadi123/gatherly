import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { pickPhoto } from '@/features/media/pick-photo';
import type { Picture } from '@/features/media/upload';
import { mediaSource } from '@/lib/media';
import { sayError } from '@/lib/say';
import { useTheme } from '@/theme/theme';

/** Wide, as covers are shown: what a person cuts out is what others see. */
const COVER: [number, number] = [32, 15];

interface CoverFieldProps {
  uri: string | null;
  onChange: (cover: Picture) => void;
  disabled?: boolean;
}

/** The cover of a circle in its own shape, and the button that chooses another. */
export function CoverField({ uri, onChange, disabled = false }: CoverFieldProps) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  const [picking, setPicking] = useState(false);

  async function choose() {
    setPicking(true);
    try {
      const picture = await pickPhoto(COVER);
      if (picture) onChange(picture);
    } catch (e) {
      sayError(e);
    } finally {
      setPicking(false);
    }
  }

  return (
    <View style={styles.section}>
      <View style={[styles.cover, { borderRadius: radius.lg, borderColor: colors.border }]}>
        {uri ? (
          <Image source={mediaSource(uri)} style={StyleSheet.absoluteFill} contentFit="cover" />
        ) : (
          <AppText color="textSecondary">{t('circles.create.noCover')}</AppText>
        )}
      </View>
      <Button
        variant="secondary"
        label={t(uri ? 'circles.create.changeCover' : 'circles.create.addCover')}
        loading={picking}
        disabled={disabled}
        onPress={() => void choose()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  cover: {
    aspectRatio: COVER[0] / COVER[1],
    borderWidth: 1,
    borderStyle: 'dashed',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
