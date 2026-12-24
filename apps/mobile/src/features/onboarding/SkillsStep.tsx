import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Chip } from '@/components/ui/Chip';
import { Notice } from '@/components/ui/Notice';
import { TextField } from '@/components/ui/TextField';
import { StepTitle } from './StepTitle';
import { MAX_SKILLS, toggleSkill, visibleSkills } from './steps';

interface SkillsStepProps {
  title: string;
  subtitle: string;
  selected: string[];
  onChange: (ids: string[]) => void;
  /** undefined while loading. */
  skills: { id: string; name: string }[] | undefined;
  failed: boolean;
}

/** Steps 2 and 3: pick up to five skills (to teach, or to learn). Searching reaches the whole list. */
export function SkillsStep({
  title,
  subtitle,
  selected,
  onChange,
  skills,
  failed,
}: SkillsStepProps) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState(false);
  const shown = visibleSkills(skills ?? [], selected, { query, expanded });

  return (
    <>
      <TextField
        label={t('onboarding.searchSkills')}
        placeholder={t('onboarding.searchSkills')}
        hideLabel
        icon="search"
        value={query}
        onChangeText={setQuery}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
      />
      <StepTitle>{title}</StepTitle>
      <AppText color="textSecondary" style={styles.subtitle}>
        {subtitle}
      </AppText>

      <View style={styles.row}>
        <AppText variant="bodyStrong" style={styles.flex}>
          {t('onboarding.skills')}
        </AppText>
        {selected.length > 0 ? (
          <AppText variant="caption" color="textSecondary">
            {t('onboarding.chosenCount', { count: selected.length, max: MAX_SKILLS })}
          </AppText>
        ) : null}
      </View>

      {failed ? <Notice tone="error" message={t('errors.network')} /> : null}
      <View style={styles.chips}>
        {shown.map((skill) => (
          <Chip
            key={skill.id}
            boxy
            label={skill.name}
            selected={selected.includes(skill.id)}
            onPress={() => onChange(toggleSkill(selected, skill.id))}
          />
        ))}
      </View>
      {skills && shown.length === 0 ? (
        <AppText variant="caption" color="textSecondary">
          {t('onboarding.noMatches')}
        </AppText>
      ) : null}

      {!query.trim() && skills && skills.length > shown.length ? (
        <Pressable accessibilityRole="button" onPress={() => setExpanded(true)} hitSlop={8}>
          <AppText color="primary">{t('onboarding.showMore')}</AppText>
        </Pressable>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  subtitle: { fontSize: 17, lineHeight: 24 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
});
