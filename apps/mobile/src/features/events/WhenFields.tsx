import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Chip } from '@/components/ui/Chip';
import { ChoiceSheet } from '@/components/ui/ChoiceSheet';
import { Notice } from '@/components/ui/Notice';
import { SelectField } from '@/components/ui/SelectField';
import { useEventTime } from './EventCard';
import { DURATIONS, type EventDraft, TIME_CHOICES, dayChoices, schedule } from './logic';

interface WhenFieldsProps {
  draft: EventDraft;
  patch: (changes: Partial<EventDraft>) => void;
}

/** The day, the start time and how long it lasts, with a line saying what that comes to. */
export function WhenFields({ draft, patch }: WhenFieldsProps) {
  const { t, i18n } = useTranslation();
  const [picking, setPicking] = useState<'day' | 'time' | null>(null);
  const planned = schedule(draft);
  const time = useEventTime();

  const dayLabel = (day: string) => {
    const [y = 0, m = 1, d = 1] = day.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(i18n.language, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });
  };
  // An event already planned further out keeps its own day in the list.
  const days = [...new Set([...(draft.day ? [draft.day] : []), ...dayChoices(new Date())])].sort();

  return (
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
          message={`${time(planned.start.toISOString())} → ${planned.end.toLocaleTimeString(i18n.language, { hour: 'numeric', minute: '2-digit' })}`}
        />
      ) : null}
      <ChoiceSheet
        visible={picking !== null}
        title={t(picking === 'time' ? 'events.create.time' : 'events.create.day')}
        options={
          picking === 'time'
            ? TIME_CHOICES.map((time) => ({ id: time, label: time }))
            : days.map((day) => ({ id: day, label: dayLabel(day) }))
        }
        selected={[picking === 'time' ? draft.time : (draft.day ?? '')]}
        onChange={([picked]) =>
          picked && patch(picking === 'time' ? { time: picked } : { day: picked })
        }
        onClose={() => setPicking(null)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
