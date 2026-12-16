import { router } from 'expo-router';
import { Fragment, useEffect, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { GoogleButton } from '@/components/GoogleButton';
import { WizardFrame } from '@/components/WizardFrame';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Checkbox } from '@/components/ui/Checkbox';
import { Notice } from '@/components/ui/Notice';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { TextField } from '@/components/ui/TextField';
import { ApiError } from '@gatherly/api-client';
import { errorKey } from '@/features/auth/errors';
import { registerWithEmail } from '@/features/auth/queries';
import {
  validateAll,
  validateDisplayName,
  validateEmail,
  validatePassword,
  validatePasswordMatch,
} from '@/features/auth/validation';
import { useTheme } from '@/theme/theme';

type Basics = { displayName: string; email: string };

/**
 * Sign-up in two short steps: who you are (name and email), then a password and the agreement.
 * Nothing is sent until the last step, and the password never leaves this screen's memory.
 */
export default function SignUpScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [step, setStep] = useState<1 | 2>(1);
  const [basics, setBasics] = useState<Basics>({ displayName: '', email: '' });
  const [secret, setSecret] = useState({ password: '', confirm: '' });
  const [agreed, setAgreed] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | undefined>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // The phone's back button on step 2 goes to step 1 (not out of sign-up, which would throw the typing away).
  useEffect(() => {
    if (step !== 2) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setError(null);
      setStep(1);
      return true;
    });
    return () => subscription.remove();
  }, [step]);

  const setBasic = (key: keyof Basics) => (value: string) =>
    setBasics((b) => ({ ...b, [key]: value }));

  function toPassword() {
    const errors = validateAll(basics, { displayName: validateDisplayName, email: validateEmail });
    setFieldErrors(errors);
    if (Object.keys(errors).length === 0) {
      setError(null);
      setStep(2);
    }
  }

  async function submit() {
    const errors: Record<string, string | undefined> = {
      ...validateAll(secret, { password: validatePassword }),
      confirm: validatePasswordMatch(secret.password, secret.confirm) ?? undefined,
      agreed: agreed ? undefined : 'validation.acceptTerms',
    };
    setFieldErrors(errors);
    setError(null);
    if (Object.values(errors).some(Boolean)) return;

    setBusy(true);
    try {
      await registerWithEmail({
        email: basics.email,
        password: secret.password,
        displayName: basics.displayName.trim().replace(/\s+/g, ' '),
      });
      // The sign-in gate moves the person on to the sign-up steps by itself.
    } catch (e) {
      if (e instanceof ApiError && e.code === 'email_taken') {
        // The email lives on step 1: take the person back to it, with the reason.
        setFieldErrors({ email: 'errors.email_taken' });
        setStep(1);
      } else if (e instanceof ApiError && e.code === 'weak_password') {
        setFieldErrors({ password: 'errors.weak_password' });
      } else setError(errorKey(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <WizardFrame
      progress={<ProgressBar value={step} max={2} segmented />}
      footer={
        step === 1 ? (
          <Button label={t('common.continue')} onPress={toPassword} />
        ) : (
          <View style={styles.footerRow}>
            <View style={styles.flex}>
              <Button
                label={t('common.back')}
                variant="secondary"
                onPress={() => {
                  setError(null);
                  setStep(1);
                }}
              />
            </View>
            <View style={styles.flexWide}>
              <Button label={t('auth.createAccount')} onPress={submit} loading={busy} />
            </View>
          </View>
        )
      }
    >
      {error ? <Notice tone="error" message={t(error)} /> : null}

      {step === 1 ? (
        <Fragment key="basics">
          <AppText variant="display" accessibilityRole="header">
            {t('auth.signUpTitle')}
          </AppText>
          <AppText variant="body" color="textSecondary">
            {t('auth.signUpIntro')}
          </AppText>
          <GoogleButton />
          <View style={styles.divider}>
            <View style={[styles.line, { backgroundColor: colors.border }]} />
            <AppText variant="caption" color="textSecondary">
              {t('auth.orUseEmail')}
            </AppText>
            <View style={[styles.line, { backgroundColor: colors.border }]} />
          </View>
          <TextField
            label={t('auth.name')}
            value={basics.displayName}
            onChangeText={setBasic('displayName')}
            error={fieldErrors.displayName}
            autoComplete="name"
            textContentType="name"
            autoCapitalize="words"
            maxLength={60}
            returnKeyType="next"
          />
          <TextField
            label={t('auth.email')}
            value={basics.email}
            onChangeText={setBasic('email')}
            error={fieldErrors.email}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            autoCorrect={false}
            returnKeyType="done"
            onSubmitEditing={toPassword}
          />
          <Card style={styles.reassure}>
            <AppText variant="bodyStrong">{t('auth.reviewedTitle')}</AppText>
            <AppText variant="caption" color="textSecondary">
              {t('auth.reviewedBody')}
            </AppText>
          </Card>
          <View style={styles.signIn}>
            <AppText variant="caption" color="textSecondary">
              {t('auth.haveAccountQuestion')}
            </AppText>
            <AppText
              variant="caption"
              color="primary"
              accessibilityRole="link"
              onPress={() => router.replace('/(auth)/sign-in')}
            >
              {t('auth.signIn')}
            </AppText>
          </View>
        </Fragment>
      ) : (
        <Fragment key="password">
          <AppText variant="display" accessibilityRole="header">
            {t('auth.secureTitle')}
          </AppText>
          <AppText variant="body" color="textSecondary">
            {t('auth.secureSubtitle')}
          </AppText>
          <Card style={styles.summary}>
            <AppText variant="label" color="textSecondary">
              {t('auth.yourAccount')}
            </AppText>
            <AppText variant="heading">{basics.displayName.trim()}</AppText>
            <AppText variant="body" color="textSecondary">
              {basics.email.trim()}
            </AppText>
          </Card>
          <TextField
            label={t('auth.password')}
            value={secret.password}
            onChangeText={(password) => setSecret((s) => ({ ...s, password }))}
            error={fieldErrors.password}
            secure
            autoComplete="new-password"
            textContentType="newPassword"
            hint={t('auth.passwordHint')}
            returnKeyType="next"
          />
          <TextField
            label={t('auth.confirmPassword')}
            value={secret.confirm}
            onChangeText={(confirm) => setSecret((s) => ({ ...s, confirm }))}
            error={fieldErrors.confirm}
            secure
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="done"
            onSubmitEditing={submit}
          />
          <Checkbox
            checked={agreed}
            onChange={setAgreed}
            accessibilityLabel={t('auth.agreeTo')}
            invalid={Boolean(fieldErrors.agreed)}
          >
            <AppText variant="body">{t('auth.agreeTo')}</AppText>
          </Checkbox>
          {fieldErrors.agreed ? (
            <AppText variant="caption" color="danger">
              {t(fieldErrors.agreed)}
            </AppText>
          ) : null}
        </Fragment>
      )}
    </WizardFrame>
  );
}

const styles = StyleSheet.create({
  footerRow: { flexDirection: 'row', gap: 12 },
  flex: { flex: 1 },
  flexWide: { flex: 2 },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  line: { flex: 1, height: StyleSheet.hairlineWidth },
  reassure: { gap: 4 },
  summary: { gap: 4 },
  signIn: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
});
