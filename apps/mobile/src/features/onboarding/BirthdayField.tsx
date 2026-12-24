import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { Wheel } from '@/components/ui/Wheel';
import { useTheme } from '@/theme/theme';
import { birthYears, daysInMonth, monthName, splitIsoDate, toIsoDate } from './birthday';

interface BirthdayFieldProps {
  /** YYYY-MM-DD, or '' until one is chosen. */
  value: string;
  onChange: (iso: string) => void;
  invalid?: boolean;
  disabled?: boolean;
}

/** One box with the birth date; it opens a sheet with a wheel each for day, month and year. */
export function BirthdayField({ value, onChange, invalid = false, disabled }: BirthdayFieldProps) {
  const { t, i18n } = useTranslation();
  const { colors, radius } = useTheme();
  const [open, setOpen] = useState(false);
  const shown = value
    ? new Date(`${value}T00:00:00Z`).toLocaleDateString(i18n.language, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : t('onboarding.chooseBirthday');

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('onboarding.birthday')}: ${shown}`}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={[
          styles.box,
          {
            borderRadius: radius.md,
            borderColor: invalid ? colors.danger : colors.border,
            backgroundColor: disabled ? colors.surfaceMuted : colors.surface,
          },
        ]}
      >
        <AppText style={styles.value}>{shown}</AppText>
        {disabled ? null : <Ionicons name="chevron-down" size={16} color={colors.text} />}
      </Pressable>
      {/* Mounted only while open, so that it always starts from the saved date. */}
      {open ? (
        <BirthdaySheet value={value} onChange={onChange} onClose={() => setOpen(false)} />
      ) : null}
    </>
  );
}

interface BirthdaySheetProps {
  value: string;
  onChange: (iso: string) => void;
  onClose: () => void;
}

/** Nothing is chosen until "Done": turning the wheels only tries dates. */
function BirthdaySheet({ value, onChange, onClose }: BirthdaySheetProps) {
  const { t, i18n } = useTranslation();
  const years = birthYears();
  const [parts, setParts] = useState(() => splitIsoDate(value || `${years[7] ?? years[0]}-01-01`));
  const numbers = (count: number) =>
    Array.from({ length: count }, (_, i) => ({ id: String(i + 1), label: String(i + 1) }));
  const columns = {
    day: numbers(daysInMonth(Number(parts.month), Number(parts.year))),
    month: numbers(12).map(({ id }) => ({ id, label: monthName(Number(id), i18n.language) })),
    year: years.map((y) => ({ id: String(y), label: String(y) })),
  };

  function turn(part: keyof typeof columns, choice: string) {
    const next = { ...parts, [part]: choice };
    // A shorter month or a non-leap year can make the day impossible (31 February): step it down.
    const longest = daysInMonth(Number(next.month), Number(next.year));
    if (Number(next.day) > longest) next.day = String(longest);
    setParts(next);
  }

  return (
    <BottomSheet
      visible
      title={t('onboarding.birthday')}
      onClose={onClose}
      footer={
        <Button
          label={t('common.done')}
          onPress={() => {
            onChange(toIsoDate(parts));
            onClose();
          }}
        />
      }
    >
      <View style={styles.wheels}>
        {(['day', 'month', 'year'] as const).map((part) => (
          <Wheel
            key={part}
            label={t(`onboarding.${part}`)}
            options={columns[part]}
            value={parts[part]}
            onChange={(id) => turn(part, id)}
          />
        ))}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 54,
    borderWidth: 1,
  },
  value: { fontSize: 17 },
  wheels: { flexDirection: 'row', gap: 10 },
});
