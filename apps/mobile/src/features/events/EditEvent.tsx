import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { TextField } from '@/components/ui/TextField';
import { errorKey } from '@/features/auth/errors';
import { pickPhoto } from '@/features/profile/pick-photo';
import { useTheme } from '@/theme/theme';
import { mediaSource } from '@/lib/media';
import { changesTo, editDraft, type EventDraft, schedule } from './logic';
import { type EventDetail, useEvent, useUpdateEvent } from './queries';
import { WhenFields } from './WhenFields';

/** Change an event before it starts. Who may come and the price stay as published. */
export function EditEvent({ eventId }: { eventId: string }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const event = useEvent(eventId);

  if (event.data) return <Form event={event.data} />;
  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader title={t('events.edit.title')} />
      {event.isError ? (
        <Notice tone="error" message={t(errorKey(event.error))} />
      ) : (
        <ActivityIndicator color={colors.primary} style={styles.spinner} />
      )}
    </View>
  );
}

function Form({ event }: { event: EventDetail }) {
  const { colors, layout, radius } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const update = useUpdateEvent(event.id);
  const [draft, setDraft] = useState(() => editDraft(event));
  const [problem, setProblem] = useState<string | null>(null);
  const patch = (changes: Partial<EventDraft>) => {
    setDraft((d) => ({ ...d, ...changes }));
    setProblem(null);
  };

  async function chooseCover() {
    try {
      const file = await pickPhoto([16, 9]);
      if (file) patch({ cover: file });
    } catch (e) {
      Alert.alert(t(errorKey(e)));
    }
  }

  function save() {
    if (draft.title.trim().length < 3) return setProblem('events.create.titleRequired');
    if (draft.description.trim().length < 10)
      return setProblem('events.create.descriptionRequired');
    const changes = changesTo(event, draft);
    const when = schedule(draft);
    if ('startsAt' in changes && when && when.start <= new Date())
      return setProblem('events.create.timePast');
    if (Object.keys(changes).length === 0 && !draft.cover) return router.back();
    update.mutate(
      { changes, cover: draft.cover },
      { onSuccess: () => router.back(), onError: (e) => setProblem(errorKey(e)) },
    );
  }

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScreenHeader title={t('events.edit.title')} />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingHorizontal: layout.screenPadding, paddingBottom: insets.bottom + 24 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <Image
          source={mediaSource(draft.cover?.uri ?? draft.from?.coverUrl)}
          style={[styles.cover, { borderRadius: radius.lg }]}
          contentFit="cover"
        />
        <Button
          variant="secondary"
          label={t('events.create.changeCover')}
          onPress={() => void chooseCover()}
        />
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
        <WhenFields draft={draft} patch={patch} />
        <TextField
          label={t('events.create.area')}
          value={draft.area}
          onChangeText={(area) => patch({ area })}
          maxLength={120}
        />
        <TextField
          label={t('events.create.venue')}
          value={draft.venue}
          onChangeText={(venue) => patch({ venue })}
          maxLength={200}
        />
        <TextField
          label={t('events.create.capacity')}
          value={draft.capacity}
          onChangeText={(capacity) => patch({ capacity })}
          keyboardType="number-pad"
          maxLength={5}
        />
        <Notice message={t('events.edit.note')} />
        {problem ? <Notice tone="error" message={t(problem)} /> : null}
        <Button label={t('common.save')} loading={update.isPending} onPress={save} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  spinner: { margin: 40 },
  content: { gap: 14 },
  cover: { width: '100%', height: 180 },
});
