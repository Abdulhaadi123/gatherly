import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { ChoiceSheet } from '@/components/ui/ChoiceSheet';
import { Notice } from '@/components/ui/Notice';
import { SelectField } from '@/components/ui/SelectField';
import { TextField } from '@/components/ui/TextField';
import { nearestCity } from '@/features/profile/nearest-city';
import type { City } from '@/features/profile/queries';
import { cityName } from '@/lib/city';
import { currentPosition } from '@/lib/location';
import { useTheme } from '@/theme/theme';
import { StepTitle } from './StepTitle';

interface LocationStepProps {
  bio: string;
  onBio: (bio: string) => void;
  cityId: string | null;
  onCity: (cityId: string | null) => void;
  /** undefined while loading. */
  cities: City[] | undefined;
  failed: boolean;
  /** i18n key of what is wrong with this step, or null: the wizard shows it, this marks the box. */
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
  const { colors, layout } = useTheme();
  const [open, setOpen] = useState(false);
  const [finding, setFinding] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const city = cities?.find((c) => c.id === cityId);
  const country = t('onboarding.countryName');

  async function findMe() {
    setProblem(null);
    setFinding(true);
    try {
      const here = await currentPosition(true);
      const near = here && nearestCity(cities ?? [], here);
      if (near) onCity(near.id);
      else setProblem(here ? 'onboarding.noCityNear' : 'onboarding.locationDenied');
    } catch {
      setProblem('onboarding.locationFailed');
    } finally {
      setFinding(false);
    }
  }

  return (
    <>
      <StepTitle>{t('onboarding.bioTitle')}</StepTitle>
      <TextField
        label={t('edit.bio')}
        hideLabel
        value={bio}
        onChangeText={onBio}
        placeholder={t('onboarding.bioPlaceholder')}
        multiline
        maxLength={500}
      />

      <View style={styles.block}>
        <AppText>{t('onboarding.locationTitle')}</AppText>
        <AppText variant="caption" color="textSecondary">
          {t('onboarding.locationHint')}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ busy: finding }}
          disabled={finding || !cities}
          onPress={() => void findMe()}
          style={[styles.mine, { minHeight: layout.minTouchTarget }]}
        >
          {finding ? (
            <ActivityIndicator size="small" color={colors.primary} />
          ) : (
            <Ionicons name="navigate" size={18} color={colors.primary} />
          )}
          <AppText variant="bodyStrong" color="primary">
            {t('onboarding.useMyLocation')}
          </AppText>
        </Pressable>
      </View>
      {problem ? <Notice message={t(problem)} /> : null}
      {failed ? <Notice tone="error" message={t('errors.network')} /> : null}
      <View style={styles.fields}>
        <SelectField
          inset
          label={t('onboarding.country')}
          value={country}
          placeholder=""
          disabled
          onPress={() => undefined}
        />
        <SelectField
          inset
          label={t('onboarding.city')}
          value={city ? cityName(city) : null}
          placeholder={t('onboarding.selectCity')}
          error={error}
          onPress={() => setOpen(true)}
        />
      </View>

      <ChoiceSheet
        visible={open}
        title={t('edit.chooseCity')}
        subtitle={country}
        searchLabel={t('edit.searchCities')}
        icon="location-outline"
        options={(cities ?? []).map((c) => ({ id: c.id, label: cityName(c) }))}
        selected={cityId ? [cityId] : []}
        onChange={(selected) => onCity(selected[0] ?? null)}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  block: { gap: 2, marginTop: 4 },
  mine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  fields: { gap: 8 },
});
