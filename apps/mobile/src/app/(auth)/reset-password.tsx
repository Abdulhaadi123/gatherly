import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';
import { useTranslation } from 'react-i18next';
import { FormScreen } from '@/components/FormScreen';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { TextField } from '@/components/ui/TextField';
import { ApiError } from '@gatherly/api-client';
import { errorKey } from '@/features/auth/errors';
import { resetPassword } from '@/features/auth/queries';
import { validateAll, validateCode, validatePassword } from '@/features/auth/validation';

export default function ResetPasswordScreen() {
  const { t } = useTranslation();
  const { email = '' } = useLocalSearchParams<{ email?: string }>();
  const [form, setForm] = useState({ code: '', newPassword: '' });
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof typeof form, string>>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    const errors = validateAll(form, { code: validateCode, newPassword: validatePassword });
    setFieldErrors(errors);
    setError(null);
    if (Object.keys(errors).length > 0) return;
    setBusy(true);
    try {
      await resetPassword({ email, code: form.code.trim(), newPassword: form.newPassword });
      Alert.alert(t('auth.resetDoneTitle'), t('auth.resetDoneBody'), [
        { text: t('common.ok'), onPress: () => router.replace('/(auth)/sign-in') },
      ]);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'invalid_code')
        setFieldErrors({ code: 'errors.invalid_code' });
      else setError(errorKey(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <FormScreen
      title={t('auth.resetTitle')}
      footer={<Button label={t('auth.resetPassword')} onPress={submit} loading={busy} />}
    >
      <AppText variant="body" color="textSecondary">
        {t('auth.resetSubtitle', { email })}
      </AppText>
      {error ? <Notice tone="error" message={t(error)} /> : null}
      <TextField
        label={t('auth.code')}
        value={form.code}
        onChangeText={(code) => setForm((f) => ({ ...f, code }))}
        error={fieldErrors.code}
        keyboardType="number-pad"
        maxLength={6}
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
      />
      <TextField
        label={t('auth.newPassword')}
        value={form.newPassword}
        onChangeText={(newPassword) => setForm((f) => ({ ...f, newPassword }))}
        error={fieldErrors.newPassword}
        secure
        autoComplete="new-password"
        textContentType="newPassword"
        hint={t('auth.passwordHint')}
      />
    </FormScreen>
  );
}
