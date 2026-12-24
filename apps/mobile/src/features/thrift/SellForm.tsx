import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { type Href, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { FormScreen } from '@/components/FormScreen';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { TextField } from '@/components/ui/TextField';
import { errorKey } from '@/features/auth/errors';
import { pickPhoto } from '@/features/media/pick-photo';
import type { Picture } from '@/features/media/upload';
import { rupees } from '@/lib/money';
import { useTheme } from '@/theme/theme';
import { MAX_TITLE, MIN_PRICE_MINOR, readyToSell } from './logic';
import { useSell } from './queries';
import { RiskNote } from './RiskNote';

/** One photo, what it is and what it should bring. A moderator looks at it before it is shown. */
export function SellForm() {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  const sell = useSell();
  const [photo, setPhoto] = useState<Picture | null>(null);
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const item = readyToSell({ title, price, photo });

  async function choose() {
    setProblem(null);
    try {
      const picked = await pickPhoto([4, 5]);
      if (picked) setPhoto(picked);
    } catch (e) {
      setProblem(errorKey(e));
    }
  }

  function submit() {
    if (!item) return;
    setProblem(null);
    sell.mutate(item, {
      // Where its state can be followed.
      onSuccess: () => router.replace('/thrift/mine' as Href),
      onError: (e) => setProblem(errorKey(e)),
    });
  }

  return (
    <FormScreen title={t('thrift.sell')}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t(photo ? 'thrift.form.changePhoto' : 'thrift.form.addPhoto')}
        onPress={() => void choose()}
        style={[
          styles.photo,
          {
            borderColor: colors.border,
            borderRadius: radius.lg,
            backgroundColor: colors.surface,
          },
        ]}
      >
        {photo ? (
          <Image
            source={{ uri: photo.uri }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            transition={150}
          />
        ) : (
          <>
            <Ionicons name="camera-outline" size={36} color={colors.textSecondary} />
            <AppText variant="bodyStrong" color="textSecondary">
              {t('thrift.form.addPhoto')}
            </AppText>
          </>
        )}
      </Pressable>
      <TextField
        label={t('thrift.form.title')}
        placeholder={t('thrift.form.titleExample')}
        value={title}
        onChangeText={setTitle}
        maxLength={MAX_TITLE}
      />
      <TextField
        label={t('thrift.form.price')}
        hint={t('thrift.form.minimum', { price: rupees(MIN_PRICE_MINOR) })}
        value={price}
        onChangeText={setPrice}
        keyboardType="numeric"
        maxLength={12}
      />
      <RiskNote />
      <AppText color="textSecondary">{t('thrift.form.review')}</AppText>
      {problem ? <Notice tone="error" message={t(problem)} /> : null}
      <Button
        variant={item ? 'primary' : 'muted'}
        label={t('thrift.form.submit')}
        disabled={!item}
        loading={sell.isPending}
        onPress={submit}
      />
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  photo: {
    aspectRatio: 0.8,
    borderWidth: 1,
    borderStyle: 'dashed',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
});
