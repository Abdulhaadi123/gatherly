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
import { Checkbox } from '@/components/ui/Checkbox';
import { Chip } from '@/components/ui/Chip';
import { ChoiceSheet } from '@/components/ui/ChoiceSheet';
import { Notice } from '@/components/ui/Notice';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { SelectField } from '@/components/ui/SelectField';
import { StepHeading } from '@/components/ui/StepHeading';
import { TextField } from '@/components/ui/TextField';
import { WizardFooter } from '@/components/ui/WizardFooter';
import { RowGroup, SwitchRow } from '@/components/ui/rows';
import { errorKey } from '@/features/auth/errors';
import { pickPhoto } from '@/features/profile/pick-photo';
import { useTheme } from '@/theme/theme';
import {
  AUDIENCES,
  CUTOFF_HOURS,
  DURATIONS,
  EVENT_CATEGORIES,
  type EventDraft,
  MAX_TICKETS,
  MIN_PRICE_RUPEES,
  TIME_CHOICES,
  type TicketDraft,
  WIZARD_STEPS,
  dayChoices,
  emptyDraft,
  schedule,
  stepError,
} from './logic';
import { useCreateEvent, usePayoutAccount } from './queries';

const STEPS = ['basics', 'when', 'rules'] as const;

/** Three steps to publish an event: what, when and where, then who may come and for how much. */
export function EventWizard({ circleId }: { circleId?: string }) {
  const { t, i18n } = useTranslation();
  const { colors, layout, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const create = useCreateEvent();
  const payout = usePayoutAccount();
  const [draft, setDraft] = useState<EventDraft>(emptyDraft);
  const [step, setStep] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const [picking, setPicking] = useState<'day' | 'time' | null>(null);
  const patch = (changes: Partial<EventDraft>) => {
    setDraft((d) => ({ ...d, ...changes }));
    setProblem(null);
  };
  const patchTicket = (index: number, changes: Partial<TicketDraft>) =>
    patch({ tickets: draft.tickets.map((x, i) => (i === index ? { ...x, ...changes } : x)) });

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
    if (step < WIZARD_STEPS - 1) return setStep(step + 1);
    if (draft.tickets.length > 0 && payout.data && !payout.data.account) {
      Alert.alert(t('events.create.payoutTitle'), t('events.create.payoutBody'), [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('events.payoutAccount.title'),
          onPress: () => router.push('/payout-account' as Href),
        },
      ]);
      return;
    }
    create.mutate(
      { draft, circleId },
      {
        onSuccess: (event) => router.replace(`/events/${event.id}` as Href),
        onError: (e) => setProblem(errorKey(e)),
      },
    );
  }

  async function chooseCover() {
    try {
      const file = await pickPhoto([16, 9]);
      if (file) patch({ cover: file });
    } catch (e) {
      Alert.alert(t(errorKey(e)));
    }
  }

  const dayLabel = (day: string) => {
    const [y = 0, m = 1, d = 1] = day.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(i18n.language, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });
  };
  const planned = schedule(draft);
  const name = STEPS[step] ?? 'basics';

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScreenHeader title={t('events.create.title')} onBack={goBack} />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingHorizontal: layout.screenPadding }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <StepHeading
          step={t('events.create.stepOf', { current: step + 1, total: WIZARD_STEPS })}
          value={step + 1}
          max={WIZARD_STEPS}
          title={t(`events.create.steps.${name}.title`)}
          subtitle={t(`events.create.steps.${name}.subtitle`)}
        />

        {step === 0 ? (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t(
                draft.cover ? 'events.create.changeCover' : 'events.create.addCover',
              )}
              onPress={() => void chooseCover()}
              style={[
                styles.cover,
                {
                  borderRadius: radius.lg,
                  borderColor: colors.border,
                  backgroundColor: colors.surface,
                },
              ]}
            >
              {draft.cover ? (
                <Image
                  source={{ uri: draft.cover.uri }}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                />
              ) : (
                <>
                  <Ionicons name="image-outline" size={30} color={colors.primary} />
                  <AppText variant="bodyStrong">{t('events.create.addCover')}</AppText>
                </>
              )}
            </Pressable>
            <TextField
              label={t('events.create.name')}
              value={draft.title}
              onChangeText={(title) => patch({ title })}
              maxLength={200}
            />
            <TextField
              label={t('events.create.description')}
              value={draft.description}
              onChangeText={(description) => patch({ description })}
              multiline
              maxLength={5000}
              hint={t('events.create.noBank')}
            />
            <AppText variant="bodyStrong">{t('events.create.category')}</AppText>
            <View style={styles.chips}>
              {EVENT_CATEGORIES.map((key) => (
                <Chip
                  key={key}
                  label={t(`events.category.${key}`)}
                  selected={draft.category === key}
                  onPress={() => patch({ category: key })}
                />
              ))}
            </View>
          </>
        ) : null}

        {step === 1 ? (
          <>
            <SelectField
              label={t('events.create.day')}
              value={draft.day ? dayLabel(draft.day) : null}
              placeholder={t('events.create.chooseDay')}
              onPress={() => setPicking('day')}
            />
            <SelectField
              label={t('events.create.time')}
              value={draft.time}
              placeholder={t('events.create.time')}
              onPress={() => setPicking('time')}
            />
            <AppText variant="bodyStrong">{t('events.create.length')}</AppText>
            <View style={styles.chips}>
              {DURATIONS.map((minutes) => (
                <Chip
                  key={minutes}
                  label={t('events.create.minutes', { count: minutes })}
                  selected={draft.durationMinutes === minutes}
                  onPress={() => patch({ durationMinutes: minutes })}
                />
              ))}
            </View>
            {planned ? (
              <Notice
                message={`${planned.start.toLocaleString(i18n.language)} → ${planned.end.toLocaleTimeString(i18n.language, { hour: 'numeric', minute: '2-digit' })}`}
              />
            ) : null}
            <TextField
              label={t('events.create.area')}
              value={draft.area}
              onChangeText={(area) => patch({ area })}
              maxLength={120}
              hint={t('events.create.areaHint')}
            />
            <TextField
              label={t('events.create.venue')}
              value={draft.venue}
              onChangeText={(venue) => patch({ venue })}
              maxLength={200}
              hint={t('events.create.venueHint')}
            />
          </>
        ) : null}

        {step === 2 ? (
          <>
            <AppText variant="bodyStrong">{t('events.create.who')}</AppText>
            <View style={styles.chips}>
              {AUDIENCES.map((key) => (
                <Chip
                  key={key}
                  label={t(`events.audience.${key}`)}
                  selected={draft.audience === key}
                  onPress={() => patch({ audience: key })}
                />
              ))}
            </View>
            <AppText variant="caption" color="textSecondary">
              {t('events.create.whoFixed')}
            </AppText>
            <TextField
              label={t('events.create.capacity')}
              value={draft.capacity}
              onChangeText={(capacity) => patch({ capacity })}
              keyboardType="number-pad"
              maxLength={5}
              hint={t('events.create.capacityHint')}
            />
            <AppText variant="bodyStrong">{t('events.create.cutoff')}</AppText>
            <View style={styles.chips}>
              {CUTOFF_HOURS.map((hours) => (
                <Chip
                  key={hours}
                  label={t('events.create.hours', { count: hours })}
                  selected={draft.cutoffHours === hours}
                  onPress={() => patch({ cutoffHours: hours })}
                />
              ))}
            </View>
            <RowGroup>
              <SwitchRow
                title={t('events.create.approval')}
                subtitle={t('events.create.approvalHint')}
                value={draft.requiresApproval}
                onValueChange={(requiresApproval) => patch({ requiresApproval })}
                last
              />
            </RowGroup>

            <AppText variant="heading">{t('events.create.tickets')}</AppText>
            <AppText variant="caption" color="textSecondary">
              {t('events.create.ticketsHint', { price: MIN_PRICE_RUPEES })}
            </AppText>
            {draft.tickets.map((ticket, index) => (
              <Card key={index} style={styles.ticket}>
                <TextField
                  label={t('events.create.ticketLabel')}
                  value={ticket.name}
                  onChangeText={(value) => patchTicket(index, { name: value })}
                  maxLength={40}
                />
                <TextField
                  label={t('events.create.price')}
                  value={ticket.price}
                  onChangeText={(price) => patchTicket(index, { price })}
                  keyboardType="number-pad"
                  maxLength={6}
                />
                <TextField
                  label={t('events.create.quantity')}
                  value={ticket.quantity}
                  onChangeText={(quantity) => patchTicket(index, { quantity })}
                  keyboardType="number-pad"
                  maxLength={5}
                />
                <Button
                  variant="secondary"
                  label={t('events.create.removeTicket')}
                  onPress={() => patch({ tickets: draft.tickets.filter((_, i) => i !== index) })}
                />
              </Card>
            ))}
            {draft.tickets.length < MAX_TICKETS ? (
              <Button
                variant="secondary"
                icon="add"
                label={t('events.create.addTicket')}
                onPress={() =>
                  patch({
                    tickets: [
                      ...draft.tickets,
                      {
                        name: draft.tickets.length === 0 ? t('events.create.standard') : '',
                        price: '',
                        quantity: '',
                      },
                    ],
                  })
                }
              />
            ) : null}

            <Checkbox
              checked={draft.conductAccepted}
              onChange={(conductAccepted) => patch({ conductAccepted })}
              accessibilityLabel={t('events.create.conduct')}
            >
              <AppText style={styles.flex}>{t('events.create.conduct')}</AppText>
            </Checkbox>
          </>
        ) : null}

        {problem ? <Notice tone="error" message={t(problem)} /> : null}
      </ScrollView>

      <WizardFooter
        next={{
          label: t(step === WIZARD_STEPS - 1 ? 'events.create.publish' : 'common.continue'),
          onPress: next,
          loading: create.isPending,
        }}
        back={{ label: t(step > 0 ? 'common.back' : 'common.cancel'), onPress: goBack }}
      />

      <ChoiceSheet
        visible={picking !== null}
        title={t(picking === 'time' ? 'events.create.time' : 'events.create.day')}
        options={
          picking === 'time'
            ? TIME_CHOICES.map((time) => ({ id: time, label: time }))
            : dayChoices(new Date()).map((day) => ({ id: day, label: dayLabel(day) }))
        }
        selected={[picking === 'time' ? draft.time : (draft.day ?? '')]}
        onChange={([picked]) =>
          picked && patch(picking === 'time' ? { time: picked } : { day: picked })
        }
        onClose={() => setPicking(null)}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  content: { gap: 14, paddingBottom: 24 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cover: {
    height: 180,
    borderWidth: 1,
    borderStyle: 'dashed',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  ticket: { gap: 10 },
});
