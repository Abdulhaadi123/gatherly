import { ApiError } from '@gatherly/api-client';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Alert, BackHandler, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { WizardFrame } from '@/components/WizardFrame';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { errorKey } from '@/features/auth/errors';
import { signOut } from '@/features/auth/queries';
import { type Draft, diffDraft, draftFromMe } from '@/features/profile/edit-form';
import {
  type Me,
  useCities,
  useCompleteOnboarding,
  useMe,
  useReplaceSkills,
  useSkills,
  useUpdateMe,
} from '@/features/profile/queries';
import { LocationStep } from './LocationStep';
import { NameStep } from './NameStep';
import { PhotoStep } from './PhotoStep';
import { SkillsStep } from './SkillsStep';
import { STEP, STEP_COUNT, firstInvalidStep, stepError, stepForMissing } from './steps';

/**
 * The five sign-up steps. Everything the person types stays on the phone until the last step, then
 * goes up in one go: birthday and gender can be set only once, so they must not be saved before the
 * person has seen the whole flow. The photo is the exception (it has to be uploaded to be shown).
 */
export function OnboardingWizard({ me }: { me: Me }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  // The freshest copy of the profile (uploads and retries replace it); `me` only seeds the first one.
  const latest = useMe().data ?? me;
  const [draft, setDraft] = useState<Draft>(() => draftFromMe(me));
  const [step, setStep] = useState(0);
  const [stepProblem, setStepProblem] = useState<string | null>(null);
  const [submitProblem, setSubmitProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const cities = useCities();
  const skills = useSkills();
  const updateMe = useUpdateMe();
  const replaceSkills = useReplaceSkills();
  const complete = useCompleteOnboarding();

  const hasPhoto = latest.photos.length > 0;
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setStepProblem(null);
    setDraft((d) => ({ ...d, [key]: value }));
  };

  const goBack = () => {
    setStepProblem(null);
    setSubmitProblem(null);
    setStep((s) => Math.max(0, s - 1));
  };

  // The phone's back button walks back through the steps instead of leaving the app half-way.
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (step > 0) {
        goBack();
        return true;
      }
      return false;
    });
    return () => subscription.remove();
  }, [step]);

  async function submit() {
    setBusy(true);
    setSubmitProblem(null);
    try {
      // Only what the server does not already have is sent, so a retry after a dropped connection never
      // tries to set the birthday twice.
      const changes = diffDraft(draftFromMe(latest), draft);
      if (Object.keys(changes.profile).length > 0) await updateMe.mutateAsync(changes.profile);
      if (changes.skills) await replaceSkills.mutateAsync(changes.skills);
      await complete.mutateAsync();
      // The sign-in gate sees the profile is now with the reviewers and moves the person on by itself.
    } catch (e) {
      if (e instanceof ApiError && e.code === 'onboarding_incomplete') {
        const missing = (e.details as { missing?: string[] } | undefined)?.missing ?? [];
        setStep(stepForMissing(missing));
      } else if (
        e instanceof ApiError &&
        (e.code === 'unknown_city' || e.code === 'unknown_skill')
      ) {
        // The phone's saved lists are out of date (a city or skill was changed on the server): fetch them
        // again and let the person choose once more instead of repeating the same mistake.
        void queryClient.invalidateQueries({ queryKey: ['ref'] });
        if (e.code === 'unknown_city') {
          setDraft((d) => ({ ...d, cityId: null }));
          setStep(STEP.location);
        } else {
          setDraft((d) => ({ ...d, teach: [], learn: [] }));
          setStep(STEP.teach);
        }
      }
      setSubmitProblem(errorKey(e));
    } finally {
      setBusy(false);
    }
  }

  function next() {
    const problem = stepError(step, draft, hasPhoto);
    setStepProblem(problem);
    if (problem) return;
    if (step < STEP_COUNT - 1) {
      setStep(step + 1);
      return;
    }
    // One last check of every step, then ask before sending: after this a moderator reads the profile.
    const wrong = firstInvalidStep(draft, hasPhoto);
    if (wrong !== null) {
      setStep(wrong);
      setStepProblem(stepError(wrong, draft, hasPhoto));
      return;
    }
    Alert.alert(t('onboarding.sendTitle'), t('onboarding.sendBody'), [
      { text: t('onboarding.goBack'), style: 'cancel' },
      { text: t('onboarding.sendIt'), onPress: () => void submit() },
    ]);
  }

  const last = step === STEP_COUNT - 1;
  const skillList = skills.data?.map((s) => ({ id: s.id, name: s.name }));

  return (
    <WizardFrame
      tagline={t('onboarding.tagline')}
      progress={
        <View style={styles.progress}>
          <AppText variant="bodyStrong" color="textSecondary">
            {t('onboarding.stepOf', { current: step + 1, total: STEP_COUNT })}
          </AppText>
          <ProgressBar value={step + 1} max={STEP_COUNT} />
        </View>
      }
      footer={
        <View style={styles.footer}>
          {step > 0 ? (
            <View style={styles.flex}>
              <Button label={t('common.back')} variant="secondary" onPress={goBack} />
            </View>
          ) : null}
          <View style={styles.flexWide}>
            <Button
              label={last ? t('onboarding.finish') : t('common.continue')}
              onPress={next}
              loading={busy}
            />
          </View>
        </View>
      }
    >
      {submitProblem ? <Notice tone="error" message={t(submitProblem)} /> : null}

      {step === STEP.name ? (
        <NameStep
          name={latest.displayName}
          email={latest.email}
          birthday={draft.dateOfBirth}
          gender={draft.gender}
          birthdayLocked={latest.dateOfBirth !== null}
          genderLocked={latest.gender !== null}
          error={stepProblem}
          onBirthday={(iso) => set('dateOfBirth', iso)}
          onGender={(g) => set('gender', g)}
          onSignOut={() => void signOut(queryClient)}
        />
      ) : null}
      {step === STEP.teach ? (
        <SkillsStep
          title={t('onboarding.teachTitle')}
          subtitle={t('onboarding.teachSubtitle')}
          selected={draft.teach}
          onChange={(ids) => set('teach', ids)}
          skills={skillList}
          failed={skills.isError}
        />
      ) : null}
      {step === STEP.learn ? (
        <SkillsStep
          title={t('onboarding.learnTitle')}
          subtitle={t('onboarding.learnSubtitle')}
          selected={draft.learn}
          onChange={(ids) => set('learn', ids)}
          skills={skillList}
          failed={skills.isError}
        />
      ) : null}
      {step === STEP.location ? (
        <LocationStep
          bio={draft.bio}
          onBio={(bio) => set('bio', bio)}
          cityId={draft.cityId}
          onCity={(id) => set('cityId', id)}
          cities={cities.data?.map((c) => ({ id: c.id, name: c.name }))}
          failed={cities.isError}
          error={stepProblem}
        />
      ) : null}
      {step === STEP.photo ? <PhotoStep photos={latest.photos} error={stepProblem} /> : null}
    </WizardFrame>
  );
}

const styles = StyleSheet.create({
  progress: { gap: 8 },
  footer: { flexDirection: 'row', gap: 12 },
  flex: { flex: 1 },
  flexWide: { flex: 2 },
});
