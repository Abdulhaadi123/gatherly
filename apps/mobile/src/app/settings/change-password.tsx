import { router } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';
import { useTranslation } from 'react-i18next';
import { FormScreen } from '@/components/FormScreen';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { TextField } from '@/components/ui/TextField';
import { ApiError } from '@gatherly/api-client';
import { errorKey } from '@/features/auth/errors';
import { changePassword } from '@/features/auth/queries';
import { validateAll, validatePassword } from '@/features/auth/validation';

export default function ChangePasswordScreen() {
  const { t } = useTranslation();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '' });
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof typeof form, string>>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    const errors = validateAll(form, {
      currentPassword: (v) => (v ? null : 'validation.passwordRequired'),
      newPassword: validatePassword,
    });
    setFieldErrors(errors);
    setError(null);
    if (Object.keys(errors).length > 0) return;
    setBusy(true);
    try {
      await changePassword(form);
      Alert.alert(t('settings.passwordChanged'), t('settings.passwordChangedBody'), [
        { text: t('common.ok'), onPress: () => router.back() },
      ]);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'invalid_credentials')
        setFieldErrors({ currentPassword: 'errors.invalid_credentials' });
      else if (e instanceof ApiError && e.code === 'weak_password')
        setFieldErrors({ newPassword: 'errors.weak_password' });
      else setError(errorKey(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <FormScreen
      title={t('settings.changePassword')}
      footer={<Button label={t('common.save')} onPress={submit} loading={busy} />}
    >
      {error ? <Notice tone="error" message={t(error)} /> : null}
      <TextField
        label={t('settings.currentPassword')}
        value={form.currentPassword}
        onChangeText={(currentPassword) => setForm((f) => ({ ...f, currentPassword }))}
        error={fieldErrors.currentPassword}
        secure
        autoComplete="current-password"
      />
      <TextField
        label={t('auth.newPassword')}
        value={form.newPassword}
        onChangeText={(newPassword) => setForm((f) => ({ ...f, newPassword }))}
        error={fieldErrors.newPassword}
        secure
        autoComplete="new-password"
        hint={t('auth.passwordHint')}
      />
    </FormScreen>
  );
}
