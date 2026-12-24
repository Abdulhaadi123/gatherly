import { ApiError } from '@gatherly/api-client';
import { useEffect, useRef, useState } from 'react';
import { BackHandler, type ScrollViewInstance, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { FormScreen } from '@/components/FormScreen';
import { AppText } from '@/components/ui/AppText';
import { Checkbox } from '@/components/ui/Checkbox';
import { Notice } from '@/components/ui/Notice';
import { StepHeading } from '@/components/ui/StepHeading';
import { TextField } from '@/components/ui/TextField';
import { WizardFooter } from '@/components/ui/WizardFooter';
import { errorKey } from '@/features/auth/errors';
import { CategoryChips, SkillField } from './CircleFields';
import { CircleSent } from './CircleSent';
import { CoverField } from './CoverField';
import {
  type CircleDraft,
  MAX_DESCRIPTION_WORDS,
  MAX_NAME_LENGTH,
  STEP_COUNT,
  countWords,
  emptyDraft,
  firstInvalidStep,
  stepError,
} from './create-circle';
import { useCreateCircle } from './queries';

const STEPS = ['name', 'category', 'cover'] as const;

/**
 * Three steps to start a circle: name and description, category and skill, cover picture. Everything
 * stays on the phone until the last step; an admin reads the circle before anyone else can see it.
 */
export function CreateCircleWizard() {
  const { t } = useTranslation();
  const create = useCreateCircle();
  const page = useRef<ScrollViewInstance>(null);
  const [draft, setDraft] = useState<CircleDraft>(emptyDraft);
  const [step, setStep] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  // Editing anything clears the message about it: it was about the old value.
  const patch = (changes: Partial<CircleDraft>) => {
    setDraft((d) => ({ ...d, ...changes }));
    setProblem(null);
  };
  /** A step, and what is wrong with it. Both are read from the top. */
  const show = (at: number, wrong: string | null = null) => {
    setStep(at);
    setProblem(wrong);
    page.current?.scrollTo({ y: 0, animated: wrong !== null });
  };
  const sent = create.data;

  // The phone's back button walks back through the steps. Nothing is left to walk through once it went out.
  useEffect(() => {
    if (step === 0 || sent) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setProblem(null);
      setStep((s) => s - 1);
      return true;
    });
    return () => subscription.remove();
  }, [step, sent]);

  function submit() {
    create.mutate(draft, {
      onError: (e) =>
        show(e instanceof ApiError && e.code === 'circle_name_taken' ? 0 : step, errorKey(e)),
    });
  }

  function next() {
    const wrong = stepError(step, draft);
    if (wrong) return show(step, wrong);
    if (step < STEP_COUNT - 1) return show(step + 1);
    const first = firstInvalidStep(draft);
    if (first !== null) return show(first, stepError(first, draft));
    submit();
  }

  function again() {
    create.reset();
    setDraft(emptyDraft());
    setStep(0);
  }

  if (sent) return <CircleSent name={sent.name} onAnother={again} />;

  const last = step === STEP_COUNT - 1;
  const words = STEPS[step] ?? 'name';
  return (
    <FormScreen bareBack onBack={step === 0 ? undefined : () => show(step - 1)} scrollRef={page}>
      <StepHeading
        barLast
        step={t('circles.create.stepOf', { current: step + 1, total: STEP_COUNT })}
        value={step + 1}
        max={STEP_COUNT}
        labels={(['basics', 'category', 'finish'] as const).map((k) =>
          t(`circles.create.progress.${k}`),
        )}
        title={t(`circles.create.${words}Title`)}
        subtitle={t(`circles.create.${words}Subtitle`)}
      />
      {problem ? (
        <Notice tone="error" title={t('circles.create.checkForm')} message={t(problem)} />
      ) : null}

      {step === 0 ? (
        <View style={styles.fields}>
          <Heading title={t('circles.create.basics')} hint={t('circles.create.basicsHint')} />
          <TextField
            icon="people-outline"
            label={t('circles.create.name')}
            placeholder={t('circles.create.namePlaceholder')}
            value={draft.name}
            onChangeText={(name) => patch({ name })}
            maxLength={MAX_NAME_LENGTH}
            hint={t('circles.create.nameHint')}
            counter
            autoCapitalize="words"
          />
          <TextField
            label={t('circles.create.description')}
            placeholder={t('circles.create.descriptionPlaceholder')}
            value={draft.description}
            onChangeText={(description) => patch({ description })}
            multiline
            hint={t('circles.create.wordCount', {
              count: countWords(draft.description),
              max: MAX_DESCRIPTION_WORDS,
            })}
          />
        </View>
      ) : null}

      {step === 1 ? (
        <View style={styles.fields}>
          <Heading title={t('circles.create.categoryOne')} />
          <CategoryChips value={draft.category} onChange={(category) => patch({ category })} />
          <SkillField
            value={draft.skillChoice}
            onChange={(skillChoice) => patch({ skillChoice })}
          />
        </View>
      ) : null}

      {step === 2 ? (
        <View style={styles.fields}>
          <Heading title={t('circles.create.cover')} hint={t('circles.create.coverHint')} />
          <CoverField
            uri={draft.cover?.uri ?? null}
            onChange={(cover) => patch({ cover })}
            disabled={create.isPending}
          />
          <Heading title={t('circles.create.visibility')} />
          <Checkbox
            top
            bare
            checked={draft.showCreator}
            onChange={(showCreator) => patch({ showCreator })}
            accessibilityLabel={t('circles.create.showCreator')}
          >
            <AppText variant="bodyStrong">{t('circles.create.showCreator')}</AppText>
            <AppText variant="caption" color="textSecondary">
              {t('circles.create.showCreatorHint')}
            </AppText>
          </Checkbox>
        </View>
      ) : null}
      {last ? (
        <AppText variant="caption" color="textSecondary" accessibilityLiveRegion="polite">
          {t(draft.cover ? 'circles.create.ready' : 'circles.create.coverMissing')}
        </AppText>
      ) : null}

      <WizardFooter
        inline
        next={{
          label: t(last ? 'circles.create.submit' : 'common.continue'),
          onPress: next,
          loading: create.isPending,
          disabled: last && !draft.cover,
        }}
        back={step > 0 ? { label: t('common.back'), onPress: () => show(step - 1) } : undefined}
      />
    </FormScreen>
  );
}

function Heading({ title, hint }: { title: string; hint?: string }) {
  return (
    <View style={styles.heading}>
      <AppText variant="heading">{title}</AppText>
      {hint ? <AppText color="textSecondary">{hint}</AppText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  heading: { gap: 2 },
  // The fields stand a little further in than the title and the buttons.
  fields: { gap: 16, paddingHorizontal: 18, paddingVertical: 14 },
});
