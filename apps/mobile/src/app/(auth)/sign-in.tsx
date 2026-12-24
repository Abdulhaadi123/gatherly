import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { FormScreen } from '@/components/FormScreen';
import { GoogleButton } from '@/components/GoogleButton';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { TextField } from '@/components/ui/TextField';
import { errorKey } from '@/features/auth/errors';
import { loginWithEmail } from '@/features/auth/queries';
import { validateAll, validateEmail } from '@/features/auth/validation';
import { AppealSheet } from '@/features/trust/AppealSheet';

export default function SignInScreen() {
  const { t } = useTranslation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof typeof form, string>>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [appealing, setAppealing] = useState(false);
  const refused = error === 'errors.account_suspended' || error === 'errors.account_banned';

  async function submit() {
    const errors = validateAll(form, {
      email: validateEmail,
      password: (v) => (v.length > 0 ? null : 'validation.passwordRequired'),
    });
    setFieldErrors(errors);
    setError(null);
    if (Object.keys(errors).length > 0) return;

    setBusy(true);
    try {
      await loginWithEmail(form);
    } catch (e) {
      setError(errorKey(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <FormScreen
      title={t('auth.signInTitle')}
      footer={<Button label={t('auth.signIn')} onPress={submit} loading={busy} />}
    >
      {error ? <Notice tone="error" message={t(error)} /> : null}
      {refused ? (
        <Button variant="secondary" label={t('appeal.title')} onPress={() => setAppealing(true)} />
      ) : null}
      {appealing ? (
        <AppealSheet
          email={form.email}
          password={form.password}
          onClose={() => setAppealing(false)}
        />
      ) : null}

      <TextField
        label={t('auth.email')}
        value={form.email}
        onChangeText={(email) => setForm((f) => ({ ...f, email }))}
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
        onChangeText={(password) => setForm((f) => ({ ...f, password }))}
        error={fieldErrors.password}
        secure
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="done"
        onSubmitEditing={submit}
      />

      <Pressable
        accessibilityRole="link"
        onPress={() =>
          router.push({ pathname: '/(auth)/forgot-password', params: { email: form.email } })
        }
        hitSlop={8}
      >
        <AppText variant="bodyStrong" color="primary">
          {t('auth.forgotPassword')}
        </AppText>
      </Pressable>

      <View style={{ gap: 12, marginTop: 8 }}>
        <AppText variant="caption" color="textSecondary" align="center">
          {t('auth.or')}
        </AppText>
        <GoogleButton />
      </View>

      <Button
        label={t('auth.noAccountSignUp')}
        variant="secondary"
        onPress={() => router.replace('/(auth)/sign-up')}
      />
    </FormScreen>
  );
}
