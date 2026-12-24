import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { I18nManager, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { type Month, dayKey, monthOf, monthWeeks, shiftMonth, toDayKey } from '@/lib/calendar';
import { useTheme } from '@/theme/theme';
import { AppText } from './AppText';

interface CalendarProps {
  /** yyyy-mm-dd, or null when nothing is chosen. */
  value: string | null;
  /** The first day that can be chosen. */
  min?: string;
  onChange: (day: string) => void;
}

/** One month at a time, Monday first. Days before `min` are greyed and cannot be tapped. */
export function Calendar({ value, min, onChange }: CalendarProps) {
  const { colors, layout } = useTheme();
  const { t, i18n } = useTranslation();
  const [shown, setShown] = useState<Month>(() => monthOf(value ?? min ?? toDayKey(new Date())));

  const title = new Date(shown.year, shown.month, 1).toLocaleDateString(i18n.language, {
    month: 'long',
    year: 'numeric',
  });
  // 5 January 2026 was a Monday.
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    new Date(2026, 0, 5 + i).toLocaleDateString(i18n.language, { weekday: 'narrow' }),
  );
  const atStart = min !== undefined && dayKey(shown.year, shown.month, 1) <= min;

  const arrow = (by: 1 | -1, disabled: boolean) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(by === 1 ? 'common.nextMonth' : 'common.previousMonth')}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => setShown((month) => shiftMonth(month, by))}
      style={[styles.arrow, { width: layout.minTouchTarget, height: layout.minTouchTarget }]}
    >
      <Ionicons
        name={(by === 1) !== I18nManager.isRTL ? 'chevron-forward' : 'chevron-back'}
        size={20}
        color={disabled ? colors.border : colors.text}
      />
    </Pressable>
  );

  return (
    <View>
      <View style={styles.head}>
        <AppText variant="heading" style={styles.title}>
          {title}
        </AppText>
        {arrow(-1, atStart)}
        {arrow(1, false)}
      </View>
      <View style={styles.week}>
        {weekdays.map((day, i) => (
          <View key={i} style={styles.cell}>
            <AppText variant="caption" color="textSecondary">
              {day}
            </AppText>
          </View>
        ))}
      </View>
      {monthWeeks(shown).map((week, row) => (
        <View key={row} style={styles.week}>
          {week.map((day, column) => {
            if (day === null) return <View key={column} style={styles.cell} />;
            const key = dayKey(shown.year, shown.month, day);
            const disabled = min !== undefined && key < min;
            const selected = key === value;
            return (
              <Pressable
                key={column}
                accessibilityRole="button"
                accessibilityLabel={new Date(shown.year, shown.month, day).toLocaleDateString(
                  i18n.language,
                  { weekday: 'long', day: 'numeric', month: 'long' },
                )}
                accessibilityState={{ selected, disabled }}
                disabled={disabled}
                onPress={() => onChange(key)}
                style={styles.cell}
              >
                <View style={[styles.day, selected && { backgroundColor: colors.primary }]}>
                  <AppText
                    variant={selected ? 'bodyStrong' : 'body'}
                    color={selected ? 'textOnPrimary' : disabled ? 'textSecondary' : 'text'}
                    style={disabled && styles.past}
                  >
                    {day}
                  </AppText>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center' },
  title: { flex: 1 },
  arrow: { alignItems: 'center', justifyContent: 'center' },
  week: { flexDirection: 'row' },
  cell: { flex: 1, height: 40, alignItems: 'center', justifyContent: 'center' },
  day: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  past: { opacity: 0.45 },
});
