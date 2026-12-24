import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Chip } from '@/components/ui/Chip';
import { ChipPicker } from '@/components/ui/ChipPicker';
import { useSkills } from '@/features/profile/queries';
import { useTheme } from '@/theme/theme';
import { CIRCLE_CATEGORIES, type CircleCategory, categoryLabelKey } from './categories';

interface CategoryChipsProps {
  value: CircleCategory | null;
  onChange: (category: CircleCategory) => void;
}

/** What a circle is about: one of the twelve kinds, with a word on what belongs there. */
export function CategoryChips({ value, onChange }: CategoryChipsProps) {
  const { t } = useTranslation();
  return (
    <View style={styles.section}>
      <View style={styles.chips}>
        {CIRCLE_CATEGORIES.map((category) => (
          <Chip
            key={category}
            low
            label={t(categoryLabelKey(category))}
            selected={value === category}
            onPress={() => onChange(category)}
          />
        ))}
      </View>
      <AppText variant="caption" color="textSecondary" accessibilityLiveRegion="polite">
        {t(`circles.create.categoryHints.${value ?? 'none'}`)}
      </AppText>
    </View>
  );
}

interface SkillFieldProps {
  /** Null = "no specific skill"; undefined = not chosen yet. */
  value: string | null | undefined;
  onChange: (skillId: string | null) => void;
}

/** The skill a circle is for, or none in particular. */
export function SkillField({ value, onChange }: SkillFieldProps) {
  const { t } = useTranslation();
  const { colors, layout, radius } = useTheme();
  const skills = useSkills();
  const none = value === null;
  return (
    <View style={styles.section}>
      <View>
        <AppText variant="heading">{t('circles.create.skillTitle')}</AppText>
        <AppText color="textSecondary">{t('circles.create.skillHint')}</AppText>
      </View>
      <ChipPicker
        options={skills.data ?? []}
        selected={value ? [value] : []}
        max={1}
        onChange={([picked]) => picked && onChange(picked)}
        searchLabel={t('circles.create.searchSkills')}
        moreLabel={t('circles.create.moreSkills')}
        faded={none}
        boxy
        above={
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: none }}
            onPress={() => onChange(null)}
            style={[
              styles.none,
              {
                minHeight: layout.minTouchTarget,
                borderRadius: radius.md,
                backgroundColor: none ? colors.primary : colors.surface,
                borderColor: none ? colors.primary : colors.border,
              },
            ]}
          >
            <AppText color={none ? 'textOnPrimary' : 'text'}>
              {t('circles.create.noSpecificSkill')}
            </AppText>
          </Pressable>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  none: { justifyContent: 'center', paddingHorizontal: 14, borderWidth: 1 },
});
