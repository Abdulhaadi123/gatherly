import { Ionicons } from '@expo/vector-icons';
import { ApiError } from '@gatherly/api-client';
import { Image } from 'expo-image';
import { type Href, router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { Chip } from '@/components/ui/Chip';
import { ChoiceSheet } from '@/components/ui/ChoiceSheet';
import { Notice } from '@/components/ui/Notice';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { SelectField } from '@/components/ui/SelectField';
import { TextField } from '@/components/ui/TextField';
import { errorKey } from '@/features/auth/errors';
import { pickPhoto } from '@/features/profile/pick-photo';
import { useSkills } from '@/features/profile/queries';
import { useTheme } from '@/theme/theme';
import { CIRCLE_CATEGORIES, categoryLabelKey } from './categories';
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

const NO_SKILL = 'NONE';

/**
 * Three steps to start a circle: name and description, category and skill, cover picture. Everything
 * stays on the phone until the last step; an admin reads the circle before anyone else can see it.
 */
export function CreateCircleWizard() {
  const { t } = useTranslation();
  const { colors, layout, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const create = useCreateCircle();
  const skills = useSkills();
  const [draft, setDraft] = useState<CircleDraft>(emptyDraft);
  const [step, setStep] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const [skillSheet, setSkillSheet] = useState(false);
  const [picking, setPicking] = useState(false);
  // Editing anything clears the message about it: it was about the old value.
  const patch = (changes: Partial<CircleDraft>) => {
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
      if (step > 0) {
        setProblem(null);
        setStep((s) => s - 1);
        return true;
      }
      return false;
    });
    return () => subscription.remove();
  }, [step]);

  function submit() {
    create.mutate(draft, {
      onSuccess: (circle) => {
        Alert.alert(t('circles.create.sentTitle'), t('circles.create.sentBody'));
        router.replace(`/circles/${circle.id}` as Href);
      },
      onError: (e) => {
        setProblem(errorKey(e));
        if (e instanceof ApiError && e.code === 'circle_name_taken') setStep(0);
      },
    });
  }

  function next() {
    const wrong = stepError(step, draft);
    setProblem(wrong);
    if (wrong) return;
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
    submit();
  }

  async function chooseCover() {
    setPicking(true);
    try {
      const file = await pickPhoto([4, 3]);
      if (file) patch({ cover: file });
    } catch (e) {
      setProblem(errorKey(e));
    } finally {
      setPicking(false);
    }
  }

  const words = countWords(draft.description);
  const skillOptions = [
    { id: NO_SKILL, label: t('circles.create.noSpecificSkill') },
    ...(skills.data ?? []).map((s) => ({ id: s.id, label: s.name })),
  ];
  const skillLabel =
    draft.skillChoice === undefined
      ? null
      : draft.skillChoice === null
        ? t('circles.create.noSpecificSkill')
        : (skills.data?.find((s) => s.id === draft.skillChoice)?.name ?? null);
  const last = step === STEP_COUNT - 1;

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScreenHeader title={t('circles.create.title')} onBack={goBack} />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingHorizontal: layout.screenPadding }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <AppText variant="bodyStrong" color="textSecondary">
          {t('circles.create.stepOf', { current: step + 1, total: STEP_COUNT })}
        </AppText>
        <ProgressBar value={step + 1} max={STEP_COUNT} segmented />

        {step === 0 ? (
          <>
            <AppText variant="display">{t('circles.create.nameTitle')}</AppText>
            <TextField
              label={t('circles.create.name')}
              value={draft.name}
              onChangeText={(name) => patch({ name })}
              maxLength={MAX_NAME_LENGTH}
              hint={t('circles.create.nameCount', {
                count: draft.name.trim().length,
                max: MAX_NAME_LENGTH,
              })}
              error={problem?.startsWith('circles.create.name') ? problem : null}
              autoCapitalize="words"
            />
            <TextField
              label={t('circles.create.description')}
              value={draft.description}
              onChangeText={(description) => patch({ description })}
              multiline
              hint={t('circles.create.wordCount', { count: words, max: MAX_DESCRIPTION_WORDS })}
              error={problem?.startsWith('circles.create.description') ? problem : null}
            />
          </>
        ) : null}

        {step === 1 ? (
          <>
            <AppText variant="display">{t('circles.create.categoryTitle')}</AppText>
            <View style={styles.chips}>
              {CIRCLE_CATEGORIES.map((c) => (
                <Chip
                  key={c}
                  label={t(categoryLabelKey(c))}
                  selected={draft.category === c}
                  onPress={() => patch({ category: c })}
                />
              ))}
            </View>
            {problem === 'circles.create.categoryRequired' ? (
              <Notice tone="error" message={t(problem)} />
            ) : null}

            <AppText variant="heading">{t('circles.create.skillTitle')}</AppText>
            <AppText color="textSecondary">{t('circles.create.skillHint')}</AppText>
            <SelectField
              value={skillLabel}
              placeholder={t('circles.create.chooseSkill')}
              onPress={() => setSkillSheet(true)}
              error={problem === 'circles.create.skillRequired' ? problem : null}
            />
            {problem === 'circles.create.skillRequired' ? (
              <Notice tone="error" message={t(problem)} />
            ) : null}
          </>
        ) : null}

        {step === 2 ? (
          <>
            <AppText variant="display">{t('circles.create.coverTitle')}</AppText>
            <AppText color="textSecondary">{t('circles.create.coverHint')}</AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t(
                draft.cover ? 'circles.create.changeCover' : 'circles.create.addCover',
              )}
              disabled={picking || create.isPending}
              onPress={() => void chooseCover()}
              style={[
                styles.cover,
                {
                  borderRadius: radius.lg,
                  borderColor:
                    problem === 'circles.create.coverRequired' ? colors.danger : colors.border,
                  backgroundColor: colors.surface,
                },
              ]}
            >
              {draft.cover ? (
                <>
                  <Image
                    source={{ uri: draft.cover.uri }}
                    style={StyleSheet.absoluteFill}
                    contentFit="cover"
                  />
                  <View
                    style={[
                      styles.change,
                      { backgroundColor: colors.overlay, borderRadius: radius.pill },
                    ]}
                  >
                    <Ionicons name="camera-outline" size={18} color={colors.textOnPrimary} />
                    <AppText variant="bodyStrong" color="textOnPrimary">
                      {t('circles.create.changeCover')}
                    </AppText>
                  </View>
                </>
              ) : (
                <View style={styles.emptyCover}>
                  <View style={[styles.plus, { backgroundColor: colors.primarySoft }]}>
                    <Ionicons name="image-outline" size={28} color={colors.primary} />
                  </View>
                  <AppText variant="heading" align="center">
                    {t('circles.create.addCover')}
                  </AppText>
                </View>
              )}
              {picking ? (
                <View
                  style={[
                    StyleSheet.absoluteFill,
                    styles.busy,
                    { backgroundColor: colors.overlay },
                  ]}
                >
                  <ActivityIndicator color={colors.textOnPrimary} />
                </View>
              ) : null}
            </Pressable>
            {problem === 'circles.create.coverRequired' ? (
              <Notice tone="error" message={t(problem)} />
            ) : null}

            <Checkbox
              checked={draft.showCreator}
              onChange={(showCreator) => patch({ showCreator })}
              accessibilityLabel={t('circles.create.showCreator')}
            >
              <AppText style={styles.flex}>{t('circles.create.showCreator')}</AppText>
            </Checkbox>
            <AppText variant="caption" color="textSecondary">
              {t('circles.create.reviewNote')}
            </AppText>
          </>
        ) : null}

        {problem && !problem.startsWith('circles.create.') ? (
          <Notice tone="error" message={t(problem)} />
        ) : null}
      </ScrollView>

      <View
        style={[
          styles.footer,
          { paddingHorizontal: layout.screenPadding, paddingBottom: insets.bottom + 12 },
        ]}
      >
        {step > 0 ? (
          <View style={styles.backSlot}>
            <Button
              label={t('common.back')}
              variant="secondary"
              onPress={goBack}
              disabled={create.isPending}
            />
          </View>
        ) : null}
        <View style={styles.flex}>
          <Button
            label={t(last ? 'circles.create.submit' : 'common.continue')}
            loading={create.isPending}
            onPress={next}
          />
        </View>
      </View>

      <ChoiceSheet
        visible={skillSheet}
        title={t('circles.create.skillTitle')}
        options={skillOptions}
        selected={
          draft.skillChoice === undefined
            ? []
            : [draft.skillChoice === null ? NO_SKILL : draft.skillChoice]
        }
        onChange={([picked]) => patch({ skillChoice: picked === NO_SKILL ? null : picked })}
        onClose={() => setSkillSheet(false)}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  // Back keeps to its text; the main button gets the rest, so long labels ("Submit for review") stay on one line.
  backSlot: { minWidth: 110 },
  content: { gap: 14, paddingBottom: 24 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cover: {
    height: 210,
    borderWidth: 1,
    borderStyle: 'dashed',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCover: { alignItems: 'center', gap: 10 },
  plus: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  change: {
    position: 'absolute',
    bottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  busy: { alignItems: 'center', justifyContent: 'center' },
  footer: { flexDirection: 'row', gap: 12, paddingTop: 10 },
});
