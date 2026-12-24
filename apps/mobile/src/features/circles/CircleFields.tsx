import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Chip } from '@/components/ui/Chip';
import { ChoiceSheet } from '@/components/ui/ChoiceSheet';
import { SelectField } from '@/components/ui/SelectField';
import { useSkills } from '@/features/profile/queries';
import { CIRCLE_CATEGORIES, type CircleCategory, categoryLabelKey } from './categories';

const NO_SKILL = 'NONE';

interface CategoryChipsProps {
  value: CircleCategory | null;
  onChange: (category: CircleCategory) => void;
}

/** What a circle is about: one of the twelve kinds. */
export function CategoryChips({ value, onChange }: CategoryChipsProps) {
  const { t } = useTranslation();
  return (
    <View style={styles.chips}>
      {CIRCLE_CATEGORIES.map((category) => (
        <Chip
          key={category}
          label={t(categoryLabelKey(category))}
          selected={value === category}
          onPress={() => onChange(category)}
        />
      ))}
    </View>
  );
}

interface SkillFieldProps {
  /** Null = "no specific skill"; undefined = not chosen yet. */
  value: string | null | undefined;
  onChange: (skillId: string | null) => void;
  error?: string | null;
}

/** The skill a circle is for, or none in particular. */
export function SkillField({ value, onChange, error }: SkillFieldProps) {
  const { t } = useTranslation();
  const skills = useSkills();
  const [open, setOpen] = useState(false);
  const options = [
    { id: NO_SKILL, label: t('circles.create.noSpecificSkill') },
    ...(skills.data ?? []).map((s) => ({ id: s.id, label: s.name })),
  ];
  const selected = value === null ? NO_SKILL : value;
  return (
    <>
      <AppText variant="heading">{t('circles.create.skillTitle')}</AppText>
      <AppText color="textSecondary">{t('circles.create.skillHint')}</AppText>
      <SelectField
        value={options.find((option) => option.id === selected)?.label ?? null}
        placeholder={t('circles.create.chooseSkill')}
        onPress={() => setOpen(true)}
        error={error}
      />
      <ChoiceSheet
        visible={open}
        title={t('circles.create.skillTitle')}
        options={options}
        selected={selected ? [selected] : []}
        onChange={([picked]) => picked && onChange(picked === NO_SKILL ? null : picked)}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
