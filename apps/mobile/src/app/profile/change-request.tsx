import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { FormScreen } from '@/components/FormScreen';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { Notice } from '@/components/ui/Notice';
import { TextField } from '@/components/ui/TextField';
import { errorKey } from '@/features/auth/errors';
import { validateDisplayName } from '@/features/auth/validation';
import { useChangeRequests, useCreateChangeRequest } from '@/features/profile/queries';

const GENDERS = ['MALE', 'FEMALE', 'OTHER'] as const;

/** Name and gender are fixed once set; this sends a request for an admin to review. */
export default function ChangeRequestScreen() {
  const { t } = useTranslation();
  const { field } = useLocalSearchParams<{ field?: string }>();
  const isName = field !== 'GENDER';
  const create = useCreateChangeRequest();
  const history = useChangeRequests();
  const [name, setName] = useState('');
  const [gender, setGender] = useState<(typeof GENDERS)[number] | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setError(null);
    if (isName) {
      const invalid = validateDisplayName(name);
      setFieldError(invalid);
      if (invalid) return;
    } else if (!gender) return;

    try {
      await create.mutateAsync(
        isName
          ? { field: 'NAME', newValue: name.trim().replace(/\s+/g, ' ') }
          : { field: 'GENDER', newValue: gender! },
      );
      Alert.alert(t('request.sentTitle'), t('request.sentBody'), [
        { text: t('common.ok'), onPress: () => router.back() },
      ]);
    } catch (e) {
      setError(errorKey(e));
    }
  }

  const past = (history.data ?? []).filter((r) => r.field === (isName ? 'NAME' : 'GENDER'));

  return (
    <FormScreen
      title={isName ? t('request.nameTitle') : t('request.genderTitle')}
      footer={<Button label={t('request.send')} onPress={submit} loading={create.isPending} />}
    >
      <AppText variant="body" color="textSecondary">
        {t('request.explain')}
      </AppText>
      {error ? <Notice tone="error" message={t(error)} /> : null}

      {isName ? (
        <TextField
          label={t('request.newName')}
          value={name}
          onChangeText={setName}
          error={fieldError}
          autoCapitalize="words"
          maxLength={60}
        />
      ) : (
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {GENDERS.map((g) => (
            <Chip
              key={g}
              label={t(`edit.genders.${g}`)}
              selected={gender === g}
              onPress={() => setGender(g)}
            />
          ))}
        </View>
      )}

      {past.length > 0 ? (
        <View style={{ gap: 6 }}>
          <AppText variant="label" color="textSecondary">
            {t('request.history')}
          </AppText>
          {past.map((r) => (
            <AppText key={r.id} variant="body">
              {`${r.newValue} · ${t(`request.status.${r.status}`)}${r.reason ? ` · ${r.reason}` : ''}`}
            </AppText>
          ))}
        </View>
      ) : null}
    </FormScreen>
  );
}
