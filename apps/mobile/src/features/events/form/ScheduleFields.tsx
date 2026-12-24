import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Calendar } from '@/components/ui/Calendar';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { ChoiceSheet } from '@/components/ui/ChoiceSheet';
import { Notice } from '@/components/ui/Notice';
import { SelectField } from '@/components/ui/SelectField';
import { toDayKey } from '@/lib/calendar';
import { useEventTime } from '../EventCard';
import { DURATIONS, type EventDraft, TIME_CHOICES, endOf, schedule, withEnd } from '../logic';

interface ScheduleFieldsProps {
  draft: EventDraft;
  patch: (changes: Partial<EventDraft>) => void;
}

type Picking = 'startDay' | 'startTime' | 'endDay' | 'endTime';

/** A calendar, the start and end, quick lengths, and a line saying what that comes to. */
export function ScheduleFields({ draft, patch }: ScheduleFieldsProps) {
  const { t, i18n } = useTranslation();
  const time = useEventTime();
  const [picking, setPicking] = useState<Picking | null>(null);
  const today = toDayKey(new Date());
  const end = endOf(draft);
  const planned = schedule(draft);
  const endDay = end ? toDayKey(end) : draft.endDay;
  const endTime = end
    ? `${String(end.getHours()).padStart(2, '0')}:${String(end.getMinutes()).padStart(2, '0')}`
    : draft.endTime;

  const dayLabel = (day: string) => {
    const [y = 0, m = 1, d = 1] = day.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(i18n.language, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
  };

  const field = (which: Picking, label: string, value: string | null, placeholder: string) => (
    <View style={styles.half}>
      <SelectField
        caps
        label={label}
        value={value}
        placeholder={placeholder}
        onPress={() => setPicking(which)}
      />
    </View>
  );
  const pickingDay = picking === 'startDay' || picking === 'endDay';
  const pickingTime = picking === 'startTime' || picking === 'endTime';

  return (
    <Card style={styles.card}>
      <Calendar value={draft.day} min={today} onChange={(day) => patch({ day })} />
      <View style={styles.row}>
        {field(
          'startDay',
          t('events.create.startDate'),
          draft.day ? dayLabel(draft.day) : null,
          t('events.create.chooseDay'),
        )}
        {field(
          'startTime',
          t('events.create.startTime'),
          draft.time || null,
          t('events.create.chooseTime'),
        )}
      </View>
      <View style={styles.row}>
        {field(
          'endDay',
          t('events.create.endDate'),
          endDay ? dayLabel(endDay) : null,
          t('events.create.chooseDay'),
        )}
        {field(
          'endTime',
          t('events.create.endTime'),
          endTime || null,
          t('events.create.chooseTime'),
        )}
      </View>
      <View style={styles.chips}>
        {DURATIONS.map((minutes) => (
          <Chip
            key={minutes}
            dense
            label={t('events.create.minutes', { count: minutes })}
            selected={draft.durationMinutes === minutes}
            onPress={() => patch({ durationMinutes: minutes })}
          />
        ))}
      </View>
      <Notice
        title={t('events.create.preview')}
        message={
          planned
            ? `${time(planned.start.toISOString())} → ${time(planned.end.toISOString())}`
            : t('events.create.previewEmpty')
        }
      />

      <BottomSheet
        visible={pickingDay}
        title={t(picking === 'endDay' ? 'events.create.endDate' : 'events.create.startDate')}
        onClose={() => setPicking(null)}
      >
        {pickingDay ? (
          <Calendar
            value={picking === 'endDay' ? endDay : draft.day}
            min={picking === 'endDay' ? (draft.day ?? today) : today}
            onChange={(day) => {
              patch(picking === 'endDay' ? withEnd(draft, { endDay: day }) : { day });
              setPicking(null);
            }}
          />
        ) : null}
      </BottomSheet>
      <ChoiceSheet
        visible={pickingTime}
        title={t(picking === 'endTime' ? 'events.create.endTime' : 'events.create.startTime')}
        options={TIME_CHOICES.map((choice) => ({ id: choice, label: choice }))}
        selected={[picking === 'endTime' ? endTime : draft.time]}
        onChange={([picked]) => {
          if (picked)
            patch(picking === 'endTime' ? withEnd(draft, { endTime: picked }) : { time: picked });
        }}
        onClose={() => setPicking(null)}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 14 },
  row: { flexDirection: 'row', gap: 10 },
  half: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
