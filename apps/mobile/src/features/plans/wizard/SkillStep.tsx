import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { TextField } from '@/components/ui/TextField';
import { useSkills } from '@/features/profile/queries';
import { type PlanDraft, SKILL_MODES } from '../logic';

const SKILL_CHIPS = 8;

interface StepProps {
  draft: PlanDraft;
  patch: (changes: Partial<PlanDraft>) => void;
}

/** A skill exchange: teach, learn or practise, and which skill. */
export function SkillStep({ draft, patch }: StepProps) {
  const { t } = useTranslation();
  const skills = useSkills();
  const [query, setQuery] = useState('');
  const [all, setAll] = useState(false);
  const matching = (skills.data ?? []).filter((s) =>
    s.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
  );
  const shown = all || query ? matching : matching.slice(0, SKILL_CHIPS);

  return (
    <>
      <View style={styles.chips}>
        {SKILL_MODES.map((mode) => (
          <Chip
            key={mode}
            label={t(`plans.mode.${mode}`)}
            selected={draft.skillMode === mode}
            onPress={() => patch({ skillMode: mode })}
          />
        ))}
      </View>
      <TextField
        label={t('plans.create.searchSkills')}
        value={query}
        onChangeText={setQuery}
        autoCapitalize="none"
      />
      <View style={styles.chips}>
        {shown.map((s) => (
          <Chip
            key={s.id}
            label={s.name}
            selected={draft.skillId === s.id}
            onPress={() => patch({ skillId: s.id })}
          />
        ))}
      </View>
      {shown.length < matching.length ? (
        <Button
          variant="secondary"
          label={t('plans.create.showMoreSkills')}
          onPress={() => setAll(true)}
        />
      ) : null}
      <Button
        variant="tonal"
        label={t('plans.create.switchToPlan')}
        onPress={() => patch({ kind: 'REGULAR' })}
      />
    </>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
