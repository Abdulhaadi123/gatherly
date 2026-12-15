import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormScreen } from '@/components/FormScreen';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { TextField } from '@/components/ui/TextField';
import { errorKey } from '@/features/auth/errors';
import { forgotPassword } from '@/features/auth/queries';
import { validateEmail } from '@/features/auth/validation';

export default function ForgotPasswordScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(typeof params.email === 'string' ? params.email : '');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    const invalid = validateEmail(email);
    setFieldError(invalid);
    setError(null);
    if (invalid) return;
    setBusy(true);
    try {
      await forgotPassword(email.trim().toLowerCase());
      // Same screen whether or not the account exists: the server never reveals that.
      router.push({
        pathname: '/(auth)/reset-password',
        params: { email: email.trim().toLowerCase() },
      });
    } catch (e) {
      setError(errorKey(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <FormScreen
      title={t('auth.forgotTitle')}
      footer={<Button label={t('auth.sendCode')} onPress={submit} loading={busy} />}
    >
      <AppText variant="body" color="textSecondary">
        {t('auth.forgotSubtitle')}
      </AppText>
      {error ? <Notice tone="error" message={t(error)} /> : null}
      <TextField
        label={t('auth.email')}
        value={email}
        onChangeText={setEmail}
        error={fieldError}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        autoCorrect={false}
        returnKeyType="done"
        onSubmitEditing={submit}
      />
    </FormScreen>
  );
}
