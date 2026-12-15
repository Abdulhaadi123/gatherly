import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { FormScreen } from '@/components/FormScreen';
import { GoogleButton } from '@/components/GoogleButton';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { TextField } from '@/components/ui/TextField';
import { ApiError } from '@gatherly/api-client';
import { errorKey } from '@/features/auth/errors';
import { registerWithEmail } from '@/features/auth/queries';
import {
  validateAll,
  validateDisplayName,
  validateEmail,
  validatePassword,
} from '@/features/auth/validation';

export default function SignUpScreen() {
  const { t } = useTranslation();
  const [form, setForm] = useState({ displayName: '', email: '', password: '' });
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof typeof form, string>>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (key: keyof typeof form) => (value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  async function submit() {
    const errors = validateAll(form, {
      displayName: validateDisplayName,
      email: validateEmail,
      password: validatePassword,
    });
    setFieldErrors(errors);
    setError(null);
    if (Object.keys(errors).length > 0) return;

    setBusy(true);
    try {
      await registerWithEmail({
        ...form,
        displayName: form.displayName.trim().replace(/\s+/g, ' '),
      });
      // The sign-in gate moves the person to the waiting room by itself.
    } catch (e) {
      if (e instanceof ApiError && e.code === 'email_taken')
        setFieldErrors({ email: 'errors.email_taken' });
      else if (e instanceof ApiError && e.code === 'weak_password')
        setFieldErrors({ password: 'errors.weak_password' });
      else setError(errorKey(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <FormScreen
      title={t('auth.signUpTitle')}
      footer={<Button label={t('auth.createAccount')} onPress={submit} loading={busy} />}
    >
      <AppText variant="body" color="textSecondary">
        {t('auth.signUpSubtitle')}
      </AppText>

      {error ? <Notice tone="error" message={t(error)} /> : null}

      <TextField
        label={t('auth.name')}
        value={form.displayName}
        onChangeText={set('displayName')}
        error={fieldErrors.displayName}
        autoComplete="name"
        textContentType="name"
        autoCapitalize="words"
        maxLength={60}
        returnKeyType="next"
      />
      <TextField
        label={t('auth.email')}
        value={form.email}
        onChangeText={set('email')}
        error={fieldErrors.email}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
        autoCorrect={false}
        returnKeyType="next"
      />
      <TextField
        label={t('auth.password')}
        value={form.password}
        onChangeText={set('password')}
        error={fieldErrors.password}
        secure
        autoComplete="new-password"
        textContentType="newPassword"
        hint={t('auth.passwordHint')}
        returnKeyType="done"
        onSubmitEditing={submit}
      />

      <View style={{ gap: 12, marginTop: 8 }}>
        <AppText variant="caption" color="textSecondary" align="center">
          {t('auth.or')}
        </AppText>
        <GoogleButton />
      </View>

      <Button
        label={t('auth.haveAccountSignIn')}
        variant="secondary"
        onPress={() => router.replace('/(auth)/sign-in')}
      />
      <AppText variant="caption" color="textSecondary" align="center">
        {t('auth.terms')}
      </AppText>
    </FormScreen>
  );
}
