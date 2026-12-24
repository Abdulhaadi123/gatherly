import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { GoogleButton } from '@/components/GoogleButton';
import { LegalText } from '@/components/LegalText';
import { WizardFrame } from '@/components/WizardFrame';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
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
import { plain } from '@/lib/tagged';
import { useTheme } from '@/theme/theme';

type Basics = { displayName: string; email: string };

/**
 * Sign-up in two short steps: who you are (name and email), then a password and the agreement.
 * Nothing is sent until the last step, and the password never leaves this screen's memory.
 */
export default function SignUpScreen() {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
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

  const goBack = () => {
    setError(null);
    setStep(1);
  };

  return (
    // A step of its own each: the second starts at the top of the page, not where the first was left.
    <WizardFrame key={step}>
      <View style={styles.heading}>
        <AppText variant="display" accessibilityRole="header">
          {t(step === 1 ? 'auth.signUpTitle' : 'auth.secureTitle')}
        </AppText>
        <AppText color="textSecondary" style={styles.subtitle}>
          {t(step === 1 ? 'auth.signUpIntro' : 'auth.secureSubtitle')}
        </AppText>
      </View>
      <ProgressBar value={step} max={2} segmented />
      {error ? <Notice tone="error" message={t(error)} /> : null}

      {step === 1 ? (
        <>
          <GoogleButton />
          <View style={styles.divider}>
            <View style={[styles.line, { backgroundColor: colors.border }]} />
            <AppText color="textSecondary">{t('auth.orUseEmail')}</AppText>
            <View style={[styles.line, { backgroundColor: colors.border }]} />
          </View>
          <TextField
            label={t('auth.name')}
            placeholder={t('auth.namePlaceholder')}
            icon="person-outline"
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
            placeholder={t('auth.emailPlaceholder')}
            icon="mail-outline"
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
          <AppText variant="caption" color="textSecondary">
            {t('auth.basicsHint')}
          </AppText>
          <View
            style={[
              styles.reassure,
              {
                borderRadius: radius.lg,
                borderColor: colors.border,
                backgroundColor: colors.primarySoft,
              },
            ]}
          >
            <View style={[styles.shield, { backgroundColor: colors.surface }]}>
              <Ionicons name="shield-checkmark-outline" size={18} color={colors.primary} />
            </View>
            <View style={styles.flex}>
              <AppText variant="bodyStrong">{t('auth.reviewedTitle')}</AppText>
              <AppText color="textSecondary">{t('auth.reviewedBody')}</AppText>
            </View>
          </View>
          <Button label={t('common.continue')} onPress={toPassword} />
        </>
      ) : (
        <>
          <View
            style={[
              styles.summary,
              {
                borderRadius: radius.lg,
                borderColor: colors.border,
                backgroundColor: colors.surfaceMuted,
              },
            ]}
          >
            <AppText variant="label" color="textSecondary">
              {t('auth.yourAccount')}
            </AppText>
            <AppText variant="heading">{basics.displayName.trim()}</AppText>
            <AppText color="textSecondary">{basics.email.trim()}</AppText>
          </View>
          <TextField
            label={t('auth.password')}
            placeholder={t('auth.passwordPlaceholder')}
            icon="lock-closed-outline"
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
            placeholder={t('auth.confirmPlaceholder')}
            icon="shield-checkmark-outline"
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
            accessibilityLabel={plain(t('auth.agreeTo'))}
            invalid={Boolean(fieldErrors.agreed)}
          >
            <LegalText sentence={t('auth.agreeTo')} />
          </Checkbox>
          {fieldErrors.agreed ? (
            <AppText variant="caption" color="danger">
              {t(fieldErrors.agreed)}
            </AppText>
          ) : null}
          <View style={styles.buttons}>
            <View style={styles.flex}>
              <Button
                label={t('common.back')}
                variant="secondary"
                disabled={busy}
                onPress={goBack}
              />
            </View>
            <View style={styles.flex}>
              <Button label={t('auth.createAccount')} tight onPress={submit} loading={busy} />
            </View>
          </View>
        </>
      )}

      <View style={[styles.signIn, { borderTopColor: colors.border }]}>
        <AppText color="textSecondary">{t('auth.haveAccountQuestion')}</AppText>
        <Pressable
          accessibilityRole="link"
          hitSlop={12}
          onPress={() => router.replace('/(auth)/sign-in')}
        >
          <AppText variant="bodyStrong" color="primary">
            {t('auth.signIn')}
          </AppText>
        </Pressable>
      </View>
    </WizardFrame>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  heading: { gap: 6 },
  subtitle: { fontSize: 17, lineHeight: 24 },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  line: { flex: 1, height: StyleSheet.hairlineWidth },
  reassure: { flexDirection: 'row', gap: 12, padding: 14, borderWidth: 1 },
  shield: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summary: { gap: 4, padding: 16, borderWidth: 1 },
  buttons: { flexDirection: 'row', gap: 12 },
  signIn: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
    marginTop: 8,
    paddingTop: 20,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
