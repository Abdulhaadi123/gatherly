import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { ChoiceSheet } from '@/components/ui/ChoiceSheet';
import { Notice } from '@/components/ui/Notice';
import { SelectField } from '@/components/ui/SelectField';
import { TextField } from '@/components/ui/TextField';

interface LocationStepProps {
  bio: string;
  onBio: (bio: string) => void;
  cityId: string | null;
  onCity: (cityId: string | null) => void;
  /** undefined while loading. */
  cities: { id: string; name: string }[] | undefined;
  failed: boolean;
  /** i18n key of what is wrong with this step, or null. */
  error: string | null;
}

/** Step 4: an optional short bio, and the city (required: events, plans and people are per city). */
export function LocationStep({
  bio,
  onBio,
  cityId,
  onCity,
  cities,
  failed,
  error,
}: LocationStepProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const city = cities?.find((c) => c.id === cityId)?.name ?? null;

  return (
    <>
      <AppText variant="display" accessibilityRole="header">
        {t('onboarding.bioTitle')}
      </AppText>
      <TextField
        label={t('edit.bio')}
        value={bio}
        onChangeText={onBio}
        placeholder={t('onboarding.bioPlaceholder')}
        multiline
        maxLength={500}
        hint={t('edit.bioCount', { count: bio.length })}
      />

      <View style={styles.block}>
        <AppText variant="heading">{t('onboarding.locationTitle')}</AppText>
        <AppText variant="caption" color="textSecondary">
          {t('onboarding.locationHint')}
        </AppText>
      </View>
      {failed ? <Notice tone="error" message={t('errors.network')} /> : null}
      <SelectField
        label={t('onboarding.country')}
        value={t('onboarding.countryName')}
        placeholder=""
        disabled
        onPress={() => undefined}
      />
      <SelectField
        label={t('edit.city')}
        value={city}
        placeholder={t('onboarding.selectCity')}
        error={error}
        onPress={() => setOpen(true)}
      />
      {error ? (
        <AppText variant="caption" color="danger">
          {t(error)}
        </AppText>
      ) : null}

      <ChoiceSheet
        visible={open}
        title={t('edit.chooseCity')}
        options={(cities ?? []).map((c) => ({ id: c.id, label: c.name }))}
        selected={cityId ? [cityId] : []}
        max={1}
        onChange={(selected) => onCity(selected[0] ?? null)}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  block: { gap: 4, marginTop: 8 },
});
