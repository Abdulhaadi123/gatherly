import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormScreen } from '@/components/FormScreen';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { TextField } from '@/components/ui/TextField';
import { ApiError } from '@gatherly/api-client';
import { errorKey } from '@/features/auth/errors';
import { resendVerification, verifyEmail } from '@/features/auth/queries';
import { validateCode } from '@/features/auth/validation';

const COOLDOWN_SECONDS = 60;

export default function VerifyEmailScreen() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [code, setCode] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);

  // Count down between "send again" presses.
  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function submit() {
    const invalid = validateCode(code);
    setFieldError(invalid);
    setError(null);
    if (invalid) return;
    setBusy(true);
    try {
      await verifyEmail(code.trim());
      await queryClient.invalidateQueries({ queryKey: ['me'] });
      router.back();
    } catch (e) {
      if (e instanceof ApiError && e.code === 'invalid_code') setFieldError('errors.invalid_code');
      else setError(errorKey(e));
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    setError(null);
    setInfo(null);
    try {
      await resendVerification();
      setInfo(t('verify.sent'));
      setWait(COOLDOWN_SECONDS);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'resend_too_soon') setWait(COOLDOWN_SECONDS);
      if (e instanceof ApiError && e.code === 'already_verified') {
        await queryClient.invalidateQueries({ queryKey: ['me'] });
        router.back();
        return;
      }
      setError(errorKey(e));
    }
  }

  return (
    <FormScreen
      title={t('verify.title')}
      footer={<Button label={t('verify.confirm')} onPress={submit} loading={busy} />}
    >
      <AppText variant="body" color="textSecondary">
        {t('verify.body')}
      </AppText>
      {error ? <Notice tone="error" message={t(error)} /> : null}
      {info ? <Notice tone="success" message={info} /> : null}
      <TextField
        label={t('auth.code')}
        value={code}
        onChangeText={setCode}
        error={fieldError}
        keyboardType="number-pad"
        maxLength={6}
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        returnKeyType="done"
        onSubmitEditing={submit}
      />
      <Button
        label={wait > 0 ? t('verify.resendIn', { seconds: wait }) : t('verify.resend')}
        variant="secondary"
        onPress={resend}
        disabled={wait > 0}
      />
    </FormScreen>
  );
}
