import { type Href, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { BackHandler, KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Notice } from '@/components/ui/Notice';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { StepHeading } from '@/components/ui/StepHeading';
import { WizardFooter } from '@/components/ui/WizardFooter';
import { errorKey } from '@/features/auth/errors';
import { useTheme } from '@/theme/theme';
import { type PlanDraft, STEP_COUNT, firstInvalidStep, stepError, titleFor } from './logic';
import { useCreatePlan } from './queries';
import { ActivityStep } from './wizard/ActivityStep';
import { DetailsStep } from './wizard/DetailsStep';
import { PreviewStep } from './wizard/PreviewStep';
import { SkillStep } from './wizard/SkillStep';

interface PlanWizardProps {
  initial: PlanDraft;
  /** Set when the plan is being made inside a circle. */
  circleId?: string;
}

/** Three steps to a plan or a skill exchange: what, the details, a look before posting. */
export function PlanWizard({ initial, circleId }: PlanWizardProps) {
  const { t } = useTranslation();
  const { colors, layout } = useTheme();
  const insets = useSafeAreaInsets();
  const create = useCreatePlan();
  const [draft, setDraft] = useState(initial);
  const [step, setStep] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);

  const patch = (changes: Partial<PlanDraft>) => {
    setDraft((d) => ({ ...d, ...changes }));
    setProblem(null);
  };

  const goBack = () => {
    setProblem(null);
    if (step === 0) router.back();
    else setStep(step - 1);
  };

  // The phone's back button walks back through the steps.
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (step === 0) return false;
      setProblem(null);
      setStep((s) => s - 1);
      return true;
    });
    return () => subscription.remove();
  }, [step]);

  function next() {
    const wrong = stepError(step, draft);
    setProblem(wrong);
    if (wrong) return;
    if (step === 0) {
      // Offer a title to start from; words the person typed themselves are left alone.
      patch({ title: titleFor(draft, (activity) => t(`plans.titlePrefill.${activity}`)) });
    }
    if (step < STEP_COUNT - 1) {
      setStep(step + 1);
      return;
    }
    const first = firstInvalidStep(draft);
    if (first !== null) {
      setStep(first);
      setProblem(stepError(first, draft));
      return;
    }
    create.mutate(
      { draft, circleId },
      {
        onSuccess: (plan) => router.replace(`/plans/${plan.id}` as Href),
        onError: (e) => setProblem(errorKey(e)),
      },
    );
  }

  const isSkill = draft.kind === 'SKILL_EXCHANGE';
  const last = step === STEP_COUNT - 1;
  const name = t(isSkill ? 'plans.create.skillExchangeTitle' : 'plans.create.title');
  const heading =
    step === 0 ? (isSkill ? 'skill' : 'activity') : step === 1 ? 'details' : 'preview';

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScreenHeader title={name} onBack={goBack} />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingHorizontal: layout.screenPadding }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <StepHeading
          step={`${t('plans.create.stepOf', { current: step + 1, total: STEP_COUNT })} · ${name}`}
          value={step + 1}
          max={STEP_COUNT}
          title={t(`plans.create.${heading}Title`)}
          subtitle={t(`plans.create.${heading}Subtitle`)}
        />
        {problem ? <Notice tone="error" message={t(problem)} /> : null}
        {step === 0 && !isSkill ? <ActivityStep draft={draft} patch={patch} /> : null}
        {step === 0 && isSkill ? <SkillStep draft={draft} patch={patch} /> : null}
        {step === 1 ? <DetailsStep draft={draft} patch={patch} circleId={circleId} /> : null}
        {last ? <PreviewStep draft={draft} circleId={circleId} /> : null}
      </ScrollView>
      <WizardFooter
        next={{
          label: t(
            last
              ? isSkill
                ? 'plans.create.postSkillExchange'
                : 'plans.create.postPlan'
              : step === 1
                ? 'plans.create.preview'
                : 'common.continue',
          ),
          onPress: next,
          loading: create.isPending,
          // Nothing to continue with until something is chosen.
          disabled: step === 0 && stepError(0, draft) !== null,
        }}
        back={{ label: t(step > 0 ? 'common.back' : 'common.cancel'), onPress: goBack }}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { gap: 14, paddingBottom: 24 },
});
