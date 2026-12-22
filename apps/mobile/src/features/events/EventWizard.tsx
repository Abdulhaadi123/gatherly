import { Ionicons } from '@expo/vector-icons';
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
import { useMyCircles } from '@/features/circles/queries';
import { useFriends } from '@/features/friends/queries';
import { pickPhoto } from '@/features/profile/pick-photo';
import { flattenPages } from '@/lib/paging';
import { useTheme } from '@/theme/theme';
import { mediaSource } from '@/lib/media';
import {
  AUDIENCES,
  CUTOFF_HOURS,
  EVENT_CATEGORIES,
  type EventDraft,
  MAX_CO_HOSTS,
  MAX_TICKETS,
  MIN_PRICE_RUPEES,
  type TicketDraft,
  WIZARD_STEPS,
  copyOf,
  emptyDraft,
  stepError,
} from './logic';
import { useCreateEvent, useEvent, useHostedEvents, usePayoutAccount } from './queries';
import { WhenFields } from './WhenFields';

const STEPS = ['basics', 'when', 'rules'] as const;
const NO_CIRCLE = 'NONE';

/** Three steps to publish an event: what, when and where, then who may come and for how much. */
function Wizard({ initial }: { initial: EventDraft }) {
  const { t } = useTranslation();
  const { colors, layout, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const create = useCreateEvent();
  const payout = usePayoutAccount();
  const [draft, setDraft] = useState<EventDraft>(initial);
  const [step, setStep] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'copy' | 'circle' | 'hosts' | null>(null);
  const past = flattenPages(useHostedEvents().data);
  const circles = flattenPages(useMyCircles().data)
    .filter((c) => c.status === 'APPROVED' && c.myStatus !== 'none' && c.myStatus !== 'requested')
    .map((c) => ({ id: c.id, label: c.name }));
  const friends = flattenPages(useFriends().data).map((c) => ({
    id: c.user.id,
    label: c.user.displayName,
  }));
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
    create.mutate(draft, {
      onSuccess: (event) => router.replace(`/events/${event.id}` as Href),
      onError: (e) => setProblem(errorKey(e)),
    });
  }

  async function chooseCover() {
    try {
      const file = await pickPhoto([16, 9]);
      if (file) patch({ cover: file });
    } catch (e) {
      Alert.alert(t(errorKey(e)));
    }
  }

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
            {!draft.from && past.length > 0 ? (
              <Button
                variant="tonal"
                icon="copy-outline"
                label={t('events.create.duplicate')}
                onPress={() => setSheet('copy')}
              />
            ) : null}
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
              {draft.cover || draft.from ? (
                <Image
                  source={mediaSource(draft.cover?.uri ?? draft.from?.coverUrl)}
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
            <WhenFields draft={draft} patch={patch} />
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

            <SelectField
              label={t('events.create.circle')}
              value={circles.find((c) => c.id === draft.circleId)?.label ?? null}
              placeholder={t('events.create.noCircle')}
              onPress={() => setSheet('circle')}
            />
            <SelectField
              label={t('events.create.coHosts')}
              value={
                draft.coHostIds.length > 0
                  ? t('events.create.coHostCount', { count: draft.coHostIds.length })
                  : null
              }
              placeholder={t('events.create.coHostsHint')}
              onPress={() =>
                friends.length > 0
                  ? setSheet('hosts')
                  : Alert.alert(t('plans.create.noFriendsTitle'), t('plans.create.noFriendsBody'))
              }
            />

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
        visible={sheet !== null}
        title={t(
          sheet === 'copy'
            ? 'events.create.duplicate'
            : sheet === 'circle'
              ? 'events.create.circle'
              : 'events.create.coHosts',
        )}
        options={
          sheet === 'copy'
            ? past.map((e) => ({ id: e.id, label: e.title }))
            : sheet === 'circle'
              ? [{ id: NO_CIRCLE, label: t('events.create.noCircle') }, ...circles]
              : friends
        }
        selected={
          sheet === 'circle'
            ? [draft.circleId ?? NO_CIRCLE]
            : sheet === 'copy'
              ? []
              : draft.coHostIds
        }
        max={sheet === 'hosts' ? MAX_CO_HOSTS : 1}
        onChange={(picked) => {
          if (sheet === 'hosts') patch({ coHostIds: picked });
          if (sheet === 'circle')
            patch({ circleId: picked[0] === NO_CIRCLE ? null : (picked[0] ?? null) });
          // A fresh form filled from the chosen event.
          if (sheet === 'copy' && picked[0])
            router.replace(`/events/new?from=${picked[0]}` as Href);
        }}
        onClose={() => setSheet(null)}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  loading: { alignItems: 'center', justifyContent: 'center', padding: 24 },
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

/** A new event: blank, inside a circle, or copied from an earlier one of mine. */
export function EventWizard({ circleId, from }: { circleId?: string; from?: string }) {
  if (from) return <CopyWizard key={from} eventId={from} />;
  return <Wizard initial={{ ...emptyDraft(), circleId: circleId ?? null }} />;
}

/** Waits for the earlier event, then starts the form from it. */
function CopyWizard({ eventId }: { eventId: string }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const event = useEvent(eventId);
  if (event.data) return <Wizard initial={copyOf(event.data)} />;
  return (
    <View style={[styles.root, styles.loading, { backgroundColor: colors.background }]}>
      {event.isError ? (
        <Notice tone="error" message={t(errorKey(event.error))} />
      ) : (
        <ActivityIndicator color={colors.primary} />
      )}
    </View>
  );
}
