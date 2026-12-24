import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { ChipPicker } from '@/components/ui/ChipPicker';
import { useSkills } from '@/features/profile/queries';
import { type PlanDraft, SKILL_MODES } from '../logic';

interface StepProps {
  draft: PlanDraft;
  patch: (changes: Partial<PlanDraft>) => void;
}

/** A skill exchange: teach, learn or practise, and which skill. */
export function SkillStep({ draft, patch }: StepProps) {
  const { t } = useTranslation();
  const skills = useSkills();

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
      <ChipPicker
        options={skills.data ?? []}
        selected={draft.skillId ? [draft.skillId] : []}
        max={1}
        onChange={([skillId]) => patch({ skillId: skillId ?? null })}
        searchLabel={t('plans.create.searchSkills')}
        moreLabel={t('plans.create.showMoreSkills')}
      />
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
