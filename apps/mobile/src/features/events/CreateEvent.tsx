import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { type Href, router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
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
import { Chip } from '@/components/ui/Chip';
import { ChipPicker } from '@/components/ui/ChipPicker';
import { ChoiceSheet } from '@/components/ui/ChoiceSheet';
import { Notice } from '@/components/ui/Notice';
import { SelectField } from '@/components/ui/SelectField';
import { TextField } from '@/components/ui/TextField';
import { errorKey } from '@/features/auth/errors';
import { useMyCircles } from '@/features/circles/queries';
import { pickPhoto } from '@/features/media/pick-photo';
import { useSkills } from '@/features/profile/queries';
import { mediaSource } from '@/lib/media';
import { flattenPages } from '@/lib/paging';
import { sayError } from '@/lib/say';
import { useTheme } from '@/theme/theme';
import { AttendanceFields } from './form/AttendanceFields';
import { HostAgreement } from './form/HostAgreement';
import { ScheduleFields } from './form/ScheduleFields';
import { TicketFields } from './form/TicketFields';
import {
  EVENT_CATEGORIES,
  type EventDraft,
  blankTicket,
  copyOf,
  emptyDraft,
  formError,
} from './logic';
import { EventStart } from './EventStart';
import { useCreateEvent, useEvent, usePayoutAccount } from './queries';

const NO_CIRCLE = 'NONE';

/** Everything about a new event on one long page, with Publish kept at the bottom. */
function Form({ start }: { start: () => EventDraft }) {
  const { t } = useTranslation();
  const { colors, layout, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const create = useCreateEvent();
  const payout = usePayoutAccount();
  const skills = useSkills();
  const [initial] = useState(start);
  const [draft, setDraft] = useState<EventDraft>(initial);
  const [problem, setProblem] = useState<string | null>(null);
  const [choosingCircle, setChoosingCircle] = useState(false);
  const circles = flattenPages(useMyCircles().data)
    .filter((c) => c.status === 'APPROVED' && c.myStatus !== 'none' && c.myStatus !== 'requested')
    .map((c) => ({ id: c.id, label: c.name }));
  const patch = (changes: Partial<EventDraft>) => {
    setDraft((d) => ({ ...d, ...changes }));
    setProblem(null);
  };
  const paid = draft.tickets.length > 0;
  const missing = formError(draft);
  const touched = draft !== initial;

  // One page holds everything, so leaving it by accident would lose everything.
  const leave = useCallback(() => {
    if (!touched) return router.back();
    Alert.alert(t('events.create.discardTitle'), t('events.create.discardBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('events.create.discard'), style: 'destructive', onPress: () => router.back() },
    ]);
  }, [touched, t]);
  useFocusEffect(
    useCallback(() => {
      const back = BackHandler.addEventListener('hardwareBackPress', () => {
        if (!touched) return false;
        leave();
        return true;
      });
      return () => back.remove();
    }, [touched, leave]),
  );

  async function chooseCover() {
    try {
      const file = await pickPhoto([1, 1]);
      if (file) patch({ cover: file });
    } catch (e) {
      sayError(e);
    }
  }

  function publish() {
    const wrong = formError(draft);
    if (wrong) return setProblem(wrong);
    if (paid && payout.data && !payout.data.account)
      return setProblem('events.create.payoutNeeded');
    create.mutate(draft, {
      onSuccess: (event) => router.replace(`/events/${event.id}` as Href),
      onError: (e) => setProblem(errorKey(e)),
    });
  }

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={[styles.content, { paddingHorizontal: layout.screenPadding }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          onPress={leave}
          style={[styles.close, { backgroundColor: colors.surface }]}
        >
          <Ionicons name="close" size={22} color={colors.text} />
        </Pressable>
        <View>
          <AppText variant="display" accessibilityRole="header">
            {t('events.create.title')}
          </AppText>
          <AppText color="textSecondary">{t('events.create.subtitle')}</AppText>
        </View>

        <View style={styles.field}>
          <AppText variant="label" color="textSecondary">
            {t('events.create.cover')}
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(
              draft.cover ? 'events.create.changeCover' : 'events.create.addCover',
            )}
            onPress={() => void chooseCover()}
            style={[styles.cover, { borderRadius: radius.lg, borderColor: colors.border }]}
          >
            {draft.cover || draft.from ? (
              <Image
                source={mediaSource(draft.cover?.uri ?? draft.from?.coverUrl)}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
              />
            ) : (
              <>
                <View style={[styles.coverIcon, { backgroundColor: colors.primarySoft }]}>
                  <Ionicons name="image-outline" size={22} color={colors.primary} />
                </View>
                <AppText variant="caption" color="textSecondary">
                  {t('events.create.addCover')}
                </AppText>
              </>
            )}
          </Pressable>
        </View>

        <TextField
          caps
          counter
          label={t('events.create.name')}
          placeholder={t('events.create.nameExample')}
          value={draft.title}
          onChangeText={(title) => patch({ title })}
          maxLength={200}
        />

        <View style={styles.field}>
          <AppText variant="label" color="textSecondary">
            {t('events.create.dateAndTime')}
          </AppText>
          <ScheduleFields draft={draft} patch={patch} />
        </View>

        <TextField
          caps
          icon="location-outline"
          label={t('events.create.area')}
          placeholder={t('events.create.areaExample')}
          value={draft.area}
          onChangeText={(area) => patch({ area })}
          maxLength={120}
          hint={t('events.create.areaHint')}
        />
        <TextField
          caps
          multiline
          icon="navigate-outline"
          label={t('events.create.venue')}
          placeholder={t('events.create.venueExample')}
          value={draft.venue}
          onChangeText={(venue) => patch({ venue })}
          maxLength={200}
          hint={t('events.create.venueHint')}
        />

        <View style={styles.field}>
          <AppText variant="label" color="textSecondary">
            {t('events.create.circle')}
          </AppText>
          <AppText variant="caption" color="textSecondary">
            {t('events.create.circleHint')}
          </AppText>
          <SelectField
            value={circles.find((c) => c.id === draft.circleId)?.label ?? null}
            placeholder={t('events.create.chooseCircle')}
            onPress={() => setChoosingCircle(true)}
          />
        </View>

        <TextField
          caps
          counter
          multiline
          optional
          label={t('events.create.description')}
          placeholder={t('events.create.descriptionExample')}
          value={draft.description}
          onChangeText={(description) => patch({ description })}
          maxLength={5000}
          hint={t('events.create.noBank')}
        />

        <View style={styles.field}>
          <AppText variant="heading">{t('events.create.category')}</AppText>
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
        </View>
        <View style={styles.field}>
          <AppText variant="heading">{t('events.create.skill')}</AppText>
          <ChipPicker
            options={skills.data ?? []}
            selected={draft.skillId ? [draft.skillId] : []}
            max={1}
            onChange={([skillId]) => patch({ skillId: skillId ?? null })}
            searchLabel={t('events.create.searchSkills')}
            moreLabel={t('events.create.moreSkills')}
            noneLabel={t('events.create.noSkill')}
          />
        </View>

        <AttendanceFields draft={draft} patch={patch} />
        <TicketFields draft={draft} patch={patch} />

        <HostAgreement draft={draft} patch={patch} />
      </ScrollView>

      <View
        style={[
          styles.footer,
          {
            paddingHorizontal: layout.screenPadding,
            paddingBottom: insets.bottom + 10,
            borderTopColor: colors.border,
          },
        ]}
      >
        {problem ? <Notice tone="error" message={t(problem)} /> : null}
        {/* Faded until everything is there, yet still pressable: a press says what is missing. */}
        <View style={missing ? styles.faded : null}>
          <Button label={t('events.create.publish')} loading={create.isPending} onPress={publish} />
        </View>
      </View>

      <ChoiceSheet
        visible={choosingCircle}
        title={t('events.create.circle')}
        options={[{ id: NO_CIRCLE, label: t('events.create.noCircle') }, ...circles]}
        selected={[draft.circleId ?? NO_CIRCLE]}
        onChange={([picked]) => {
          if (picked) patch({ circleId: picked === NO_CIRCLE ? null : picked });
        }}
        onClose={() => setChoosingCircle(false)}
      />
    </KeyboardAvoidingView>
  );
}

/** A new event: blank, inside a circle, or copied from an earlier one of mine. */
export function CreateEvent({ circleId, from }: { circleId?: string; from?: string }) {
  const { t } = useTranslation();
  const [fresh, setFresh] = useState(false);
  if (from) return <Copy key={from} eventId={from} />;
  if (!fresh) return <EventStart onNew={() => setFresh(true)} />;
  return (
    <Form
      start={() => ({
        ...emptyDraft(),
        circleId: circleId ?? null,
        // A new event starts as a paid one; a free one is a tick away.
        tickets: [blankTicket(t('events.create.standard'))],
      })}
    />
  );
}

/** Waits for the earlier event, then starts the form from it. */
function Copy({ eventId }: { eventId: string }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const event = useEvent(eventId);
  const found = event.data;
  if (found) return <Form start={() => copyOf(found)} />;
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

const styles = StyleSheet.create({
  root: { flex: 1 },
  loading: { alignItems: 'center', justifyContent: 'center', padding: 24 },
  content: { gap: 18, paddingTop: 8, paddingBottom: 24 },
  close: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  field: { gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cover: {
    height: 190,
    borderWidth: 1,
    borderStyle: 'dashed',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  coverIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: { gap: 8, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
  faded: { opacity: 0.5 },
});
