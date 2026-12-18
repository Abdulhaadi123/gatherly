import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { type Href, router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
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
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { ChoiceSheet } from '@/components/ui/ChoiceSheet';
import { Notice } from '@/components/ui/Notice';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { SelectField } from '@/components/ui/SelectField';
import { TextField } from '@/components/ui/TextField';
import { RowGroup, SwitchRow } from '@/components/ui/rows';
import { errorKey } from '@/features/auth/errors';
import { useFriends } from '@/features/friends/queries';
import { pickPhoto } from '@/features/profile/pick-photo';
import { useSkills } from '@/features/profile/queries';
import { flattenPages } from '@/lib/paging';
import { useTheme } from '@/theme/theme';
import {
  ACTIVITY_ICON,
  MAIN_ACTIVITIES,
  MAX_FRIENDS_COUNT,
  MAX_TITLE_LENGTH,
  MORE_ACTIVITIES,
  type PlanDraft,
  SKILL_MODES,
  STEP_COUNT,
  dayOptions,
  firstInvalidStep,
  parseDay,
  stepError,
} from './logic';
import { useCreatePlan } from './queries';

const SKILL_CHIPS = 8;

interface PlanWizardProps {
  initial: PlanDraft;
  /** Set when the plan is being made inside a circle. */
  circleId?: string;
}

/** Three steps to a plan or a skill exchange: what, the details, a look before posting. */
export function PlanWizard({ initial, circleId }: PlanWizardProps) {
  const { t, i18n } = useTranslation();
  const { colors, radius, layout } = useTheme();
  const insets = useSafeAreaInsets();
  const create = useCreatePlan();
  const [draft, setDraft] = useState(initial);
  const [step, setStep] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const [query, setQuery] = useState('');
  const [tagging, setTagging] = useState(false);
  const skills = useSkills();
  const friends = useFriends();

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

  async function chooseCover() {
    try {
      const file = await pickPhoto([4, 3]);
      if (file) patch({ cover: file });
    } catch (e) {
      Alert.alert(t(errorKey(e)));
    }
  }

  const isSkill = draft.kind === 'SKILL_EXCHANGE';
  const skillName = (s: { name: string }) => s.name;
  const matching = (skills.data ?? []).filter((s) =>
    skillName(s).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
  );
  const shownSkills = more || query ? matching : matching.slice(0, SKILL_CHIPS);
  const friendOptions = flattenPages(friends.data).map((c) => ({
    id: c.user.id,
    label: c.user.displayName,
  }));
  const days = dayOptions(new Date());
  const dayLabel = (day: string, index: number) =>
    index === 0
      ? t('plans.create.today')
      : index === 1
        ? t('plans.create.tomorrow')
        : parseDay(day).toLocaleDateString(i18n.language, { weekday: 'short', day: 'numeric' });
  const last = step === STEP_COUNT - 1;
  const what = isSkill
    ? [
        draft.skillMode ? t(`plans.mode.${draft.skillMode}`) : null,
        skills.data?.find((s) => s.id === draft.skillId)?.name,
      ]
        .filter(Boolean)
        .join(' · ')
    : draft.activity === 'custom'
      ? draft.activityCustom
      : draft.activity
        ? t(`plans.activity.${draft.activity}`)
        : '';

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScreenHeader
        title={t(isSkill ? 'plans.create.skillExchangeTitle' : 'plans.create.title')}
        onBack={goBack}
      />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingHorizontal: layout.screenPadding }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <AppText variant="bodyStrong" color="textSecondary">
          {t('plans.create.stepOf', { current: step + 1, total: STEP_COUNT })}
        </AppText>
        <ProgressBar value={step + 1} max={STEP_COUNT} segmented />
        {problem ? <Notice tone="error" message={t(problem)} /> : null}

        {step === 0 && !isSkill ? (
          <>
            <AppText variant="display">{t('plans.create.activityTitle')}</AppText>
            <View style={styles.grid}>
              {(more ? [...MAIN_ACTIVITIES, ...MORE_ACTIVITIES] : MAIN_ACTIVITIES).map((key) => {
                const selected = draft.activity === key;
                return (
                  <Pressable
                    key={key}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected }}
                    onPress={() => patch({ activity: key })}
                    style={[
                      styles.tile,
                      {
                        borderRadius: radius.lg,
                        borderColor: selected ? colors.primary : colors.border,
                        backgroundColor: selected ? colors.primarySoft : colors.surface,
                      },
                    ]}
                  >
                    <Ionicons name={ACTIVITY_ICON[key]} size={28} color={colors.primary} />
                    <AppText variant="bodyStrong" align="center">
                      {t(`plans.activity.${key}`)}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
            {draft.activity === 'custom' ? (
              <TextField
                label={t('plans.create.customLabel')}
                value={draft.activityCustom}
                onChangeText={(activityCustom) => patch({ activityCustom })}
                maxLength={60}
              />
            ) : null}
            {!more ? (
              <Button
                variant="secondary"
                label={t('plans.create.moreActivities')}
                onPress={() => setMore(true)}
              />
            ) : null}
            <Button
              variant="secondary"
              label={t('plans.create.makeSkillExchange')}
              onPress={() => {
                setMore(false);
                patch({ kind: 'SKILL_EXCHANGE' });
              }}
            />
          </>
        ) : null}

        {step === 0 && isSkill ? (
          <>
            <AppText variant="display">{t('plans.create.skillTitle')}</AppText>
            <View style={styles.chips}>
              {SKILL_MODES.map((mode) => (
                <Chip
                  key={mode}
                  label={t(`plans.mode.${mode}`)}
                  selected={draft.skillMode === mode}
                  onPress={() => patch({ skillMode: mode })}
                />
              ))}
            </View>
            <TextField
              label={t('plans.create.searchSkills')}
              value={query}
              onChangeText={setQuery}
              autoCapitalize="none"
            />
            <View style={styles.chips}>
              {shownSkills.map((s) => (
                <Chip
                  key={s.id}
                  label={skillName(s)}
                  selected={draft.skillId === s.id}
                  onPress={() => patch({ skillId: s.id })}
                />
              ))}
            </View>
            {shownSkills.length < matching.length ? (
              <Button
                variant="secondary"
                label={t('plans.create.showMoreSkills')}
                onPress={() => setMore(true)}
              />
            ) : null}
            <Button
              variant="secondary"
              label={t('plans.create.switchToPlan')}
              onPress={() => {
                setMore(false);
                patch({ kind: 'REGULAR' });
              }}
            />
          </>
        ) : null}

        {step === 1 ? (
          <>
            <AppText variant="display">{t('plans.create.detailsTitle')}</AppText>
            <TextField
              label={t('plans.create.titleLabel')}
              value={draft.title}
              onChangeText={(title) => patch({ title })}
              maxLength={MAX_TITLE_LENGTH}
              hint={t('plans.create.titleCount', {
                count: draft.title.length,
                max: MAX_TITLE_LENGTH,
              })}
            />

            <AppText variant="bodyStrong">{t('plans.create.dayLabel')}</AppText>
            <View style={styles.chips}>
              <Chip
                label={t('plans.anyDay')}
                selected={draft.day === null}
                onPress={() => patch({ day: null })}
              />
              {days.map((day, index) => (
                <Chip
                  key={day}
                  label={dayLabel(day, index)}
                  selected={draft.day === day}
                  onPress={() => patch({ day })}
                />
              ))}
            </View>

            <TextField
              label={t('plans.create.areaLabel')}
              value={draft.area}
              onChangeText={(area) => patch({ area })}
              maxLength={120}
              hint={t('plans.create.areaHint')}
            />

            <Card style={styles.stepper}>
              <AppText variant="bodyStrong" style={styles.flex}>
                {t('plans.create.friendsCount')}
              </AppText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('plans.create.fewer')}
                disabled={draft.friendsCount === 0}
                onPress={() => patch({ friendsCount: draft.friendsCount - 1 })}
                hitSlop={8}
              >
                <Ionicons
                  name="remove-circle-outline"
                  size={34}
                  color={draft.friendsCount === 0 ? colors.border : colors.primary}
                />
              </Pressable>
              <AppText variant="heading" style={styles.count} align="center">
                {draft.friendsCount}
              </AppText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('plans.create.more')}
                disabled={draft.friendsCount === MAX_FRIENDS_COUNT}
                onPress={() => patch({ friendsCount: draft.friendsCount + 1 })}
                hitSlop={8}
              >
                <Ionicons
                  name="add-circle-outline"
                  size={34}
                  color={draft.friendsCount === MAX_FRIENDS_COUNT ? colors.border : colors.primary}
                />
              </Pressable>
            </Card>

            <SelectField
              label={t('plans.create.tagLabel')}
              value={
                draft.taggedFriendIds.length > 0
                  ? t('plans.create.taggedCount', { count: draft.taggedFriendIds.length })
                  : null
              }
              placeholder={t('plans.create.tagPlaceholder')}
              onPress={() =>
                friendOptions.length > 0
                  ? setTagging(true)
                  : Alert.alert(t('plans.create.noFriendsTitle'), t('plans.create.noFriendsBody'))
              }
            />

            <RowGroup>
              {circleId ? null : (
                <SwitchRow
                  title={t('plans.create.friendsOnly')}
                  subtitle={t('plans.create.friendsOnlyHint')}
                  value={draft.friendsOnly}
                  onValueChange={(friendsOnly) => patch({ friendsOnly })}
                />
              )}
              <SwitchRow
                title={t('plans.create.firstTimers')}
                subtitle={t('plans.create.firstTimersHint')}
                value={draft.firstTimersWelcome}
                onValueChange={(firstTimersWelcome) => patch({ firstTimersWelcome })}
                last
              />
            </RowGroup>

            {draft.cover ? (
              <Image
                source={{ uri: draft.cover.uri }}
                style={[styles.cover, { borderRadius: radius.md }]}
                contentFit="cover"
              />
            ) : null}
            <Button
              variant="secondary"
              label={t(draft.cover ? 'plans.create.changeCover' : 'plans.create.addCover')}
              onPress={() => void chooseCover()}
            />
            {draft.cover ? (
              <Button
                variant="secondary"
                label={t('plans.create.removeCover')}
                onPress={() => patch({ cover: null })}
              />
            ) : null}
          </>
        ) : null}

        {last ? (
          <>
            <AppText variant="display">{t('plans.create.previewTitle')}</AppText>
            <Card elevated style={styles.preview}>
              {draft.cover ? (
                <Image
                  source={{ uri: draft.cover.uri }}
                  style={[styles.cover, { borderRadius: radius.md }]}
                  contentFit="cover"
                />
              ) : null}
              <AppText variant="label" color="primary">
                {what}
              </AppText>
              <AppText variant="title">{draft.title.trim()}</AppText>
              <AppText color="textSecondary">
                {draft.day
                  ? parseDay(draft.day).toLocaleDateString(i18n.language, {
                      weekday: 'long',
                      day: 'numeric',
                      month: 'long',
                    })
                  : t('plans.anyDay')}
                {draft.area.trim() ? ` · ${draft.area.trim()}` : ''}
              </AppText>
              {draft.friendsCount > 0 ? (
                <AppText color="textSecondary">
                  {t('plans.bringing', { count: draft.friendsCount })}
                </AppText>
              ) : null}
              {!circleId && draft.friendsOnly ? (
                <AppText color="textSecondary">{t('plans.create.friendsOnlyNote')}</AppText>
              ) : null}
              {draft.firstTimersWelcome ? (
                <AppText color="textSecondary">{t('plans.firstTimers')}</AppText>
              ) : null}
            </Card>
            <AppText variant="caption" color="textSecondary">
              {t('plans.create.lifetime')}
            </AppText>
          </>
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
            label={t(
              last
                ? isSkill
                  ? 'plans.create.postSkillExchange'
                  : 'plans.create.postPlan'
                : 'common.continue',
            )}
            loading={create.isPending}
            onPress={next}
          />
        </View>
      </View>

      <ChoiceSheet
        visible={tagging}
        title={t('plans.create.tagLabel')}
        options={friendOptions}
        selected={draft.taggedFriendIds}
        max={10}
        onChange={(taggedFriendIds) => patch({ taggedFriendIds })}
        onClose={() => setTagging(false)}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  backSlot: { minWidth: 110 },
  content: { gap: 14, paddingBottom: 24 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: {
    width: '48%',
    flexGrow: 1,
    minHeight: 104,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 10,
  },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  count: { minWidth: 28 },
  cover: { width: '100%', aspectRatio: 4 / 3 },
  preview: { gap: 8 },
  footer: { flexDirection: 'row', gap: 12, paddingTop: 10 },
});
