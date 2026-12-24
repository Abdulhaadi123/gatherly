import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { FormScreen } from '@/components/FormScreen';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { ChipPicker } from '@/components/ui/ChipPicker';
import { ChoiceSheet } from '@/components/ui/ChoiceSheet';
import { Notice } from '@/components/ui/Notice';
import { Section } from '@/components/ui/Section';
import { SelectField } from '@/components/ui/SelectField';
import { TextField } from '@/components/ui/TextField';
import { errorKey } from '@/features/auth/errors';
import { validateBirthday } from '@/features/auth/validation';
import { SentRequests } from '@/features/friends/SentRequests';
import { BirthdayField } from '@/features/onboarding/BirthdayField';
import { type Draft, diffDraft, draftFromMe } from '@/features/profile/edit-form';
import { PhotoGrid } from '@/features/profile/photo-grid';
import { PromptsEditor } from '@/features/profile/PromptsEditor';
import {
  type Me,
  useCities,
  useInterests,
  useReplaceInterests,
  useReplacePrompts,
  useReplaceSkills,
  useMe,
  useSkills,
  useUpdateMe,
} from '@/features/profile/queries';
import { cityName } from '@/lib/city';

const GENDERS = ['MALE', 'FEMALE', 'OTHER'] as const;
const MAX_SKILLS = 5;
const MAX_INTERESTS = 10;

export default function EditProfileScreen() {
  const { t } = useTranslation();
  const me = useMe();
  if (!me.data)
    return (
      <FormScreen title={t('profile.editProfile')}>
        {me.isError ? <Notice tone="error" message={t('errors.network')} /> : <AppText>…</AppText>}
      </FormScreen>
    );
  // The form is its own component so the draft starts from the loaded profile and is not reset by later refetches.
  return <EditForm me={me.data} />;
}

function EditForm({ me }: { me: Me }) {
  const { t, i18n } = useTranslation();
  const original = useMemo(() => draftFromMe(me), [me.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const [draft, setDraft] = useState<Draft>(original);
  const [pickingCity, setPickingCity] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [birthdayError, setBirthdayError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const cities = useCities();
  const skills = useSkills();
  const interests = useInterests();
  const updateMe = useUpdateMe();
  const replaceSkills = useReplaceSkills();
  const replaceInterests = useReplaceInterests();
  const replacePrompts = useReplacePrompts();

  const changes = diffDraft(original, draft);
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));
  const city = cities.data?.find((c) => c.id === draft.cityId);
  const born = original.dateOfBirth
    ? new Date(`${original.dateOfBirth}T00:00:00`).toLocaleDateString(i18n.language, {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : '';

  async function save() {
    setError(null);
    const birthday =
      !original.dateOfBirth && draft.dateOfBirth.trim()
        ? validateBirthday(draft.dateOfBirth)
        : null;
    setBirthdayError(birthday);
    if (birthday) return;

    setSaving(true);
    try {
      // Sequential on purpose: each call returns the full profile, and a failure stops the rest with nothing half-hidden.
      if (Object.keys(changes.profile).length > 0) await updateMe.mutateAsync(changes.profile);
      if (changes.skills) await replaceSkills.mutateAsync(changes.skills);
      if (changes.interests) await replaceInterests.mutateAsync(changes.interests);
      if (changes.prompts) await replacePrompts.mutateAsync(changes.prompts);
      router.back();
    } catch (e) {
      setError(errorKey(e));
    } finally {
      setSaving(false);
    }
  }

  function leave() {
    if (!changes.any) return router.back();
    Alert.alert(t('edit.discardTitle'), t('edit.discardBody'), [
      { text: t('edit.keepEditing'), style: 'cancel' },
      { text: t('edit.discard'), style: 'destructive', onPress: () => router.back() },
    ]);
  }

  return (
    <FormScreen
      title={t('profile.editProfile')}
      onBack={leave}
      headerRight={
        <Button
          label={t('common.save')}
          onPress={save}
          loading={saving}
          disabled={!changes.any}
          compact
        />
      }
    >
      {error ? <Notice tone="error" message={t(error)} /> : null}

      <Section title={t('edit.photos')} help={t('edit.photosHelp')}>
        <PhotoGrid photos={me.photos} />
      </Section>

      <Section title={t('edit.aboutYou')}>
        <TextField
          label={t('edit.displayName')}
          aside={t('edit.managed')}
          value={me.displayName}
          locked
          onChangeText={() => undefined}
          hint={t('edit.nameAdminManaged')}
        />
        <RequestLink field="NAME" pending={me.pendingChangeRequests.includes('NAME')} />
        <TextField
          label={t('edit.bio')}
          aside={`${draft.bio.length}/500`}
          placeholder={t('edit.bioExample')}
          value={draft.bio}
          onChangeText={(v) => set('bio', v)}
          multiline
          maxLength={500}
        />
        <TextField
          label={t('edit.university')}
          placeholder={t('edit.universityExample')}
          value={draft.university}
          onChangeText={(v) => set('university', v)}
          maxLength={80}
        />
        <TextField
          label={t('edit.workplace')}
          placeholder={t('edit.workplaceExample')}
          value={draft.workplace}
          onChangeText={(v) => set('workplace', v)}
          maxLength={80}
          hint={t('edit.shownHint')}
        />
        <SelectField
          label={t('edit.city')}
          aside={t('edit.required')}
          icon="location-outline"
          value={city ? cityName(city) : null}
          placeholder={t('edit.chooseCity')}
          onPress={() => setPickingCity(true)}
        />

        <View style={styles.group}>
          <View style={styles.labelRow}>
            <AppText variant="bodyStrong" style={styles.flex}>
              {t('edit.birthday')}
            </AppText>
            {me.ageRange ? (
              <AppText variant="caption" color="textSecondary">
                {t('edit.shownAs', { range: me.ageRange })}
              </AppText>
            ) : null}
          </View>
          {original.dateOfBirth ? (
            <SelectField value={born} placeholder={born} disabled onPress={() => undefined} />
          ) : (
            <BirthdayField
              value={draft.dateOfBirth}
              onChange={(iso) => set('dateOfBirth', iso)}
              invalid={birthdayError !== null}
            />
          )}
          <AppText variant="caption" color={birthdayError ? 'danger' : 'textSecondary'}>
            {t(
              birthdayError ??
                (original.dateOfBirth ? 'edit.birthdayLocked' : 'edit.birthdayPrivate'),
            )}
          </AppText>
        </View>

        <View style={styles.group}>
          <AppText variant="bodyStrong">{t('edit.gender')}</AppText>
          {original.gender ? (
            <AppText>{t(`edit.genders.${original.gender}`)}</AppText>
          ) : (
            <View style={styles.chips}>
              {GENDERS.map((g) => (
                <Chip
                  key={g}
                  label={t(`edit.genders.${g}`)}
                  selected={draft.gender === g}
                  onPress={() => set('gender', g)}
                />
              ))}
            </View>
          )}
          <AppText variant="caption" color="textSecondary">
            {original.gender ? t('edit.genderLocked') : t('edit.genderOnce')}
          </AppText>
          {original.gender ? (
            <RequestLink field="GENDER" pending={me.pendingChangeRequests.includes('GENDER')} />
          ) : null}
        </View>
      </Section>

      {(['teach', 'learn'] as const).map((side) => (
        <Section key={side} title={t(`edit.${side}Title`)} help={t(`edit.${side}Help`)}>
          <ChipPicker
            options={skills.data ?? []}
            selected={draft[side]}
            max={MAX_SKILLS}
            onChange={(ids) => set(side, ids)}
            searchLabel={t('events.create.searchSkills')}
            moreLabel={t('events.create.moreSkills')}
          />
        </Section>
      ))}

      <Section title={t('edit.starters')} help={t('edit.startersHelp')}>
        <PromptsEditor prompts={draft.prompts} onChange={(prompts) => set('prompts', prompts)} />
      </Section>

      <Section title={t('profile.interests')} help={t('edit.pickInterests')}>
        <ChipPicker
          options={interests.data ?? []}
          selected={draft.interests}
          max={MAX_INTERESTS}
          onChange={(ids) => set('interests', ids)}
          searchLabel={t('edit.searchInterests')}
          moreLabel={t('edit.showMore')}
        />
      </Section>

      <SentRequests />

      <ChoiceSheet
        visible={pickingCity}
        title={t('edit.chooseCity')}
        searchLabel={t('edit.searchCities')}
        icon="location-outline"
        options={(cities.data ?? []).map((c) => ({ id: c.id, label: cityName(c) }))}
        selected={draft.cityId ? [draft.cityId] : []}
        max={1}
        onChange={([picked]) => set('cityId', picked ?? null)}
        onClose={() => setPickingCity(false)}
      />
    </FormScreen>
  );
}

/** Name and gender are changed by the team: this asks for it, or says one is already waiting. */
function RequestLink({ field, pending }: { field: 'NAME' | 'GENDER'; pending: boolean }) {
  const { t } = useTranslation();
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => router.push({ pathname: '/profile/change-request', params: { field } })}
      hitSlop={8}
    >
      <AppText variant="bodyStrong" color="primary">
        {pending
          ? t('edit.requestPending')
          : t(field === 'NAME' ? 'edit.requestNameChange' : 'edit.requestGenderChange')}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  group: { gap: 8 },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chips: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
});
