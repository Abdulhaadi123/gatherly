import Ionicons from '@expo/vector-icons/Ionicons';
import { I18nManager, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/theme/theme';
import { openEvent, useEventDates } from './EventCard';
import type { EventCard as Event } from './queries';

/** The column titles above the schedule rows. */
export function ScheduleHead() {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  return (
    <View
      style={[
        styles.head,
        {
          backgroundColor: colors.surface,
          borderTopLeftRadius: radius.md,
          borderTopRightRadius: radius.md,
        },
      ]}
    >
      <AppText variant="title">{t('events.schedule.title')}</AppText>
      <AppText variant="caption" color="textSecondary">
        {t('events.schedule.hint')}
      </AppText>
      <View style={[styles.columns, { borderTopColor: colors.border }]}>
        <AppText variant="label" color="textSecondary" style={styles.date}>
          {t('events.schedule.date')}
        </AppText>
        <AppText variant="label" color="textSecondary" style={styles.flex}>
          {t('events.schedule.event')}
        </AppText>
        <AppText variant="label" color="textSecondary">
          {t('events.schedule.time')}
        </AppText>
      </View>
    </View>
  );
}

/** One line of the schedule. Neighbouring days get different shades, so a day reads as a block. */
export function ScheduleRow({ event, shade }: { event: Event; shade: 'A' | 'B' }) {
  const { colors } = useTheme();
  const dates = useEventDates();
  const { t } = useTranslation();
  const from = event.circle?.name ?? t('events.schedule.independent');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${event.title}. ${dates.dayNumber(event.startsAt)} ${dates.monthShort(event.startsAt)}, ${dates.clock(event.startsAt)}`}
      onPress={() => openEvent(event.id)}
      style={[styles.row, { backgroundColor: shade === 'A' ? colors.scheduleA : colors.scheduleB }]}
    >
      <View style={[styles.date, styles.day]}>
        <AppText variant="title" color="textOnPrimary">
          {dates.dayNumber(event.startsAt)}
        </AppText>
        <AppText variant="label" color="textOnPrimary">
          {dates.monthShort(event.startsAt)}
        </AppText>
      </View>
      <View style={styles.flex}>
        <AppText variant="bodyStrong" color="textOnPrimary" numberOfLines={1}>
          {event.title}
        </AppText>
        <AppText variant="caption" color="textOnPrimary" numberOfLines={1}>
          {from}
        </AppText>
      </View>
      <AppText variant="caption" color="textOnPrimary">
        {dates.clock(event.startsAt)}
      </AppText>
      <Ionicons
        name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'}
        size={18}
        color={colors.textOnPrimary}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  head: { paddingHorizontal: 14, paddingTop: 14, gap: 2 },
  columns: {
    flexDirection: 'row',
    gap: 12,
    borderTopWidth: 1,
    paddingVertical: 8,
    marginTop: 8,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  date: { width: 44 },
  day: { alignItems: 'center' },
  flex: { flex: 1 },
});
