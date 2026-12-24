import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { LegalText } from '@/components/LegalText';
import { AppText } from '@/components/ui/AppText';
import { TextField } from '@/components/ui/TextField';
import type { Draft } from '@/features/profile/edit-form';
import { useTheme } from '@/theme/theme';
import { BirthdayField } from './BirthdayField';
import { StepTitle } from './StepTitle';

const GENDERS = ['MALE', 'FEMALE', 'OTHER'] as const;

interface NameStepProps {
  name: string;
  email: string;
  birthday: string;
  gender: Draft['gender'];
  /** Birthday and gender can be set only once; a profile that already has them shows them as read-only. */
  birthdayLocked: boolean;
  genderLocked: boolean;
  /** i18n key of what is wrong with this step, or null: the wizard shows it, this marks the box. */
  error: string | null;
  onName: (name: string) => void;
  onBirthday: (iso: string) => void;
  onGender: (gender: Draft['gender']) => void;
}

/** Step 1: confirm or correct the name, choose a birthday (18+) and a gender. */
export function NameStep({
  name,
  email,
  birthday,
  gender,
  birthdayLocked,
  genderLocked,
  error,
  onName,
  onBirthday,
  onGender,
}: NameStepProps) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();

  return (
    <>
      <StepTitle>{t('onboarding.nameTitle')}</StepTitle>
      <TextField
        label={t('edit.displayName')}
        hideLabel
        value={name}
        onChangeText={onName}
        autoCapitalize="words"
        autoComplete="name"
        maxLength={60}
        hint={t('onboarding.nameHint')}
      />

      <View style={styles.row}>
        <AppText style={styles.flex}>{t('onboarding.birthday')}</AppText>
        <AppText variant="caption" color="textSecondary">
          {t('onboarding.over18')}
        </AppText>
      </View>
      <BirthdayField
        value={birthday}
        onChange={onBirthday}
        disabled={birthdayLocked}
        invalid={error === 'onboarding.birthdayRequired' || error === 'validation.age'}
      />

      <AppText>{t('edit.gender')}</AppText>
      <View style={styles.row}>
        {GENDERS.map((g) => {
          const on = gender === g;
          return (
            <Pressable
              key={g}
              accessibilityRole="radio"
              accessibilityState={{ checked: on, disabled: genderLocked }}
              disabled={genderLocked}
              onPress={() => onGender(g)}
              style={[
                styles.gender,
                {
                  borderRadius: radius.md,
                  borderColor: on
                    ? colors.primary
                    : error === 'onboarding.genderRequired'
                      ? colors.danger
                      : colors.border,
                  backgroundColor: on ? colors.primary : colors.surface,
                },
              ]}
            >
              <AppText
                variant={on ? 'bodyStrong' : 'body'}
                color={on ? 'textOnPrimary' : 'text'}
                numberOfLines={1}
              >
                {`${on ? '✓ ' : ''}${t(`edit.genders.${g}`)}`}
              </AppText>
            </Pressable>
          );
        })}
      </View>
      <AppText variant="caption" color="textSecondary">
        {t('onboarding.genderPrivate')}
      </AppText>

      <LegalText
        sentence={t('onboarding.terms')}
        variant="caption"
        color="textSecondary"
        style={styles.note}
      />
      <AppText variant="caption" color="textSecondary" style={styles.note}>
        {t('onboarding.signedInAs', { email })}
      </AppText>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  gender: {
    flex: 1,
    minHeight: 52,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  note: { marginTop: 8 },
});
