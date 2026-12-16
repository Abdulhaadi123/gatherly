import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Chip } from '@/components/ui/Chip';
import { ChoiceSheet } from '@/components/ui/ChoiceSheet';
import { Notice } from '@/components/ui/Notice';
import { SelectField } from '@/components/ui/SelectField';
import { TextField } from '@/components/ui/TextField';
import type { Draft } from '@/features/profile/edit-form';
import { birthYears, daysInMonth, monthName, splitIsoDate, toIsoDate } from './birthday';

const GENDERS = ['MALE', 'FEMALE', 'OTHER'] as const;
type Part = 'day' | 'month' | 'year';

interface NameStepProps {
  name: string;
  email: string;
  birthday: string;
  gender: Draft['gender'];
  /** Birthday and gender can be set only once; a profile that already has them shows them as read-only. */
  birthdayLocked: boolean;
  genderLocked: boolean;
  /** i18n key of what is wrong with this step, or null. */
  error: string | null;
  onBirthday: (iso: string) => void;
  onGender: (gender: Draft['gender']) => void;
  onSignOut: () => void;
}

/** Step 1: confirm the name, choose a birthday (18+) and a gender. */
export function NameStep({
  name,
  email,
  birthday,
  gender,
  birthdayLocked,
  genderLocked,
  error,
  onBirthday,
  onGender,
  onSignOut,
}: NameStepProps) {
  const { t, i18n } = useTranslation();
  // The three parts are kept apart so a half-finished choice (only the year) is not lost between taps.
  const [parts, setParts] = useState(() => splitIsoDate(birthday));
  const [sheet, setSheet] = useState<Part | null>(null);

  const monthNumber = Number(parts.month) || 1;
  const yearNumber = Number(parts.year) || null;
  const options = useMemo(
    () => ({
      day: Array.from({ length: daysInMonth(monthNumber, yearNumber) }, (_, i) => ({
        id: String(i + 1),
        label: String(i + 1),
      })),
      month: Array.from({ length: 12 }, (_, i) => ({
        id: String(i + 1),
        label: monthName(i + 1, i18n.language),
      })),
      year: birthYears().map((y) => ({ id: String(y), label: String(y) })),
    }),
    [monthNumber, yearNumber, i18n.language],
  );

  function choose(part: Part, value: string) {
    const next = { ...parts, [part]: value };
    // Moving to a shorter month or a non-leap year can make the chosen day impossible (31 February): step it down.
    const longest = daysInMonth(Number(next.month) || 1, Number(next.year) || null);
    if (next.day && Number(next.day) > longest) next.day = String(longest);
    setParts(next);
    onBirthday(toIsoDate(next));
  }

  const sheetPart = sheet ?? 'day';
  const sheetTitle = {
    day: t('onboarding.day'),
    month: t('onboarding.month'),
    year: t('onboarding.year'),
  };

  return (
    <>
      <AppText variant="display" accessibilityRole="header">
        {t('onboarding.nameTitle')}
      </AppText>
      <TextField
        label={t('edit.displayName')}
        value={name}
        onChangeText={() => undefined}
        locked
        hint={t('onboarding.nameHint')}
      />

      <View style={styles.row}>
        <AppText variant="bodyStrong" style={styles.flex}>
          {t('onboarding.birthday')}
        </AppText>
        <AppText variant="caption" color="textSecondary">
          {t('onboarding.over18')}
        </AppText>
      </View>
      <View style={styles.dateRow}>
        {(['day', 'month', 'year'] as const).map((part) => (
          <SelectField
            key={part}
            value={
              parts[part]
                ? part === 'month'
                  ? monthName(Number(parts.month), i18n.language)
                  : parts[part]
                : null
            }
            placeholder={t(`onboarding.${part}`)}
            disabled={birthdayLocked}
            error={
              error === 'onboarding.birthdayRequired' || error === 'validation.age' ? error : null
            }
            onPress={() => setSheet(part)}
          />
        ))}
      </View>

      <AppText variant="bodyStrong">{t('edit.gender')}</AppText>
      <View style={styles.chips}>
        {GENDERS.map((g) => (
          <Chip
            key={g}
            label={t(`edit.genders.${g}`)}
            selected={gender === g}
            onPress={genderLocked ? undefined : () => onGender(g)}
          />
        ))}
      </View>
      <AppText variant="caption" color="textSecondary">
        {t('onboarding.genderPrivate')}
      </AppText>

      {error ? <Notice tone="error" message={t(error)} /> : null}

      <AppText variant="caption" color="textSecondary">
        {t('onboarding.terms')}
      </AppText>
      <View style={styles.row}>
        <AppText variant="caption" color="textSecondary" style={styles.flex}>
          {t('onboarding.signedInAs', { email })}
        </AppText>
        <Pressable accessibilityRole="button" onPress={onSignOut} hitSlop={12}>
          <AppText variant="caption" color="primary">
            {t('onboarding.notYou')}
          </AppText>
        </Pressable>
      </View>

      <ChoiceSheet
        visible={sheet !== null}
        title={sheetTitle[sheetPart]}
        options={options[sheetPart]}
        selected={parts[sheetPart] ? [parts[sheetPart]] : []}
        max={1}
        onChange={(selected) => selected[0] && choose(sheetPart, selected[0])}
        onClose={() => setSheet(null)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dateRow: { flexDirection: 'row', gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
});
