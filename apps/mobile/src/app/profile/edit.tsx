import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { FormScreen } from '@/components/FormScreen';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { ChoiceSheet } from '@/components/ui/ChoiceSheet';
import { Notice } from '@/components/ui/Notice';
import { SectionLabel } from '@/components/ui/rows';
import { TextField } from '@/components/ui/TextField';
import { errorKey } from '@/features/auth/errors';
import { validateBirthday } from '@/features/auth/validation';
import { type Draft, diffDraft, draftFromMe } from '@/features/profile/edit-form';
import { PhotoGrid } from '@/features/profile/photo-grid';
import { Tag } from '@/features/profile/components';
import {
  type Me,
  useCities,
  useInterests,
  usePromptQuestions,
  useReplaceInterests,
  useReplacePrompts,
  useReplaceSkills,
  useMe,
  useSkills,
  useUpdateMe,
} from '@/features/profile/queries';

type Sheet = null | 'city' | 'teach' | 'learn' | 'interests' | { prompt: number };
const GENDERS = ['MALE', 'FEMALE', 'OTHER'] as const;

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
  const { t } = useTranslation();
  const original = useMemo(() => draftFromMe(me), [me.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const [draft, setDraft] = useState<Draft>(original);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [error, setError] = useState<string | null>(null);
  const [birthdayError, setBirthdayError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const cities = useCities();
  const skills = useSkills();
  const questions = usePromptQuestions();
  const interests = useInterests();
  const updateMe = useUpdateMe();
  const replaceSkills = useReplaceSkills();
  const replaceInterests = useReplaceInterests();
  const replacePrompts = useReplacePrompts();

  const changes = diffDraft(original, draft);
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  const label = (list: { id: string; name: string }[] | undefined, id: string) =>
    list?.find((x) => x.id === id)?.name ?? '';
  const skillOptions = (skills.data ?? []).map((s) => ({ id: s.id, label: s.name }));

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

  const sheetProps = (() => {
    if (sheet === 'city')
      return {
        title: t('edit.city'),
        options: (cities.data ?? []).map((c) => ({ id: c.id, label: c.name })),
        selected: draft.cityId ? [draft.cityId] : [],
        max: 1,
        onChange: (s: string[]) => set('cityId', s[0] ?? null),
      };
    if (sheet === 'teach')
      return {
        title: t('profile.canTeach'),
        options: skillOptions,
        selected: draft.teach,
        max: 5,
        onChange: (s: string[]) => set('teach', s),
      };
    if (sheet === 'learn')
      return {
        title: t('profile.wantToLearn'),
        options: skillOptions,
        selected: draft.learn,
        max: 5,
        onChange: (s: string[]) => set('learn', s),
      };
    if (sheet === 'interests')
      return {
        title: t('profile.interests'),
        options: (interests.data ?? []).map((i) => ({ id: i.id, label: i.name })),
        selected: draft.interests,
        max: 10,
        onChange: (s: string[]) => set('interests', s),
      };
    if (sheet && typeof sheet === 'object') {
      const index = sheet.prompt;
      const taken = draft.prompts.map((p) => p.questionId);
      return {
        title: t('edit.chooseQuestion'),
        options: (questions.data ?? [])
          .filter((q) => q.id === draft.prompts[index]?.questionId || !taken.includes(q.id))
          .map((q) => ({ id: q.id, label: q.text })),
        selected: draft.prompts[index] ? [draft.prompts[index].questionId] : [],
        max: 1,
        onChange: (s: string[]) => {
          const next = [...draft.prompts];
          next[index] = { questionId: s[0]!, answer: next[index]?.answer ?? '' };
          set('prompts', next);
        },
      };
    }
    return null;
  })();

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

      <SectionLabel>{t('edit.photos')}</SectionLabel>
      <PhotoGrid photos={me.photos} />

      <SectionLabel>{t('edit.aboutYou')}</SectionLabel>
      <TextField
        label={t('edit.displayName')}
        value={me.displayName}
        locked
        onChangeText={() => undefined}
        hint={t('edit.nameAdminManaged')}
      />
      <Pressable
        accessibilityRole="link"
        onPress={() =>
          router.push({ pathname: '/profile/change-request', params: { field: 'NAME' } })
        }
      >
        <AppText variant="bodyStrong" color="primary">
          {me.pendingChangeRequests.includes('NAME')
            ? t('edit.requestPending')
            : t('edit.requestNameChange')}
        </AppText>
      </Pressable>
      <TextField
        label={t('edit.bio')}
        value={draft.bio}
        onChangeText={(v) => set('bio', v)}
        multiline
        maxLength={500}
        hint={t('edit.bioCount', { count: draft.bio.length })}
      />
      <TextField
        label={t('edit.university')}
        value={draft.university}
        onChangeText={(v) => set('university', v)}
        maxLength={80}
      />
      <TextField
        label={t('edit.workplace')}
        value={draft.workplace}
        onChangeText={(v) => set('workplace', v)}
        maxLength={80}
      />

      <Pressable accessibilityRole="button" onPress={() => setSheet('city')}>
        <TextField
          label={t('edit.city')}
          value={label(
            cities.data?.map((c) => ({ id: c.id, name: c.name })),
            draft.cityId ?? '',
          )}
          onChangeText={() => undefined}
          locked
          placeholder={t('edit.chooseCity')}
          pointerEvents="none"
        />
      </Pressable>

      <TextField
        label={t('edit.birthday')}
        value={draft.dateOfBirth}
        onChangeText={(v) => set('dateOfBirth', v)}
        locked={!!original.dateOfBirth}
        placeholder="YYYY-MM-DD"
        keyboardType="numbers-and-punctuation"
        maxLength={10}
        error={birthdayError}
        hint={original.dateOfBirth ? t('edit.birthdayLocked') : t('edit.birthdayPrivate')}
      />

      <View style={{ gap: 8 }}>
        <AppText variant="bodyStrong">{t('edit.gender')}</AppText>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {GENDERS.map((g) => (
            <Chip
              key={g}
              label={t(`edit.genders.${g}`)}
              selected={draft.gender === g}
              onPress={original.gender ? undefined : () => set('gender', g)}
            />
          ))}
        </View>
        <AppText variant="caption" color="textSecondary">
          {original.gender ? t('edit.genderLocked') : t('edit.genderOnce')}
        </AppText>
        {original.gender ? (
          <Pressable
            accessibilityRole="link"
            onPress={() =>
              router.push({ pathname: '/profile/change-request', params: { field: 'GENDER' } })
            }
          >
            <AppText variant="bodyStrong" color="primary">
              {me.pendingChangeRequests.includes('GENDER')
                ? t('edit.requestPending')
                : t('edit.requestGenderChange')}
            </AppText>
          </Pressable>
        ) : null}
      </View>

      <SectionLabel>{t('edit.skills')}</SectionLabel>
      <PickerRow
        title={t('profile.canTeach')}
        ids={draft.teach}
        nameOf={(id) => label(skills.data, id)}
        onPress={() => setSheet('teach')}
      />
      <PickerRow
        title={t('profile.wantToLearn')}
        ids={draft.learn}
        nameOf={(id) => label(skills.data, id)}
        onPress={() => setSheet('learn')}
      />

      <SectionLabel>{t('edit.starters')}</SectionLabel>
      {[0, 1, 2].map((i) => {
        const prompt = draft.prompts[i];
        return (
          <View key={i} style={{ gap: 8 }}>
            <Pressable accessibilityRole="button" onPress={() => setSheet({ prompt: i })}>
              <AppText variant="bodyStrong" color={prompt ? 'text' : 'primary'}>
                {prompt
                  ? (questions.data?.find((q) => q.id === prompt.questionId)?.text ?? '…')
                  : t('edit.addStarter')}
              </AppText>
            </Pressable>
            {prompt ? (
              <TextField
                label={t('edit.yourAnswer')}
                value={prompt.answer}
                onChangeText={(answer) =>
                  set(
                    'prompts',
                    draft.prompts.map((p, idx) => (idx === i ? { ...p, answer } : p)),
                  )
                }
                maxLength={200}
                hint={t('edit.answerCount', { count: prompt.answer.length })}
              />
            ) : null}
          </View>
        );
      })}

      <SectionLabel>{t('profile.interests')}</SectionLabel>
      <PickerRow
        title={t('edit.pickInterests')}
        ids={draft.interests}
        nameOf={(id) => label(interests.data, id)}
        onPress={() => setSheet('interests')}
      />

      {sheetProps ? <ChoiceSheet visible {...sheetProps} onClose={() => setSheet(null)} /> : null}
    </FormScreen>
  );
}

function PickerRow({
  title,
  ids,
  nameOf,
  onPress,
}: {
  title: string;
  ids: string[];
  nameOf: (id: string) => string;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={{ gap: 8 }}
    >
      <AppText variant="bodyStrong">{title}</AppText>
      {ids.length === 0 ? (
        <AppText variant="body" color="primary">
          {t('edit.tapToChoose')}
        </AppText>
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {ids.map((id) => (
            <Tag key={id} label={nameOf(id)} />
          ))}
        </View>
      )}
    </Pressable>
  );
}
