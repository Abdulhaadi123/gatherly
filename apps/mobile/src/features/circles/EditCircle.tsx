import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { FormScreen } from '@/components/FormScreen';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { RowGroup, SwitchRow } from '@/components/ui/rows';
import { TextField } from '@/components/ui/TextField';
import { errorKey } from '@/features/auth/errors';
import { pickPhoto } from '@/features/media/pick-photo';
import type { Picture } from '@/features/media/upload';
import { mediaSource } from '@/lib/media';
import { sayError } from '@/lib/say';
import { useTheme } from '@/theme/theme';
import { CategoryChips, SkillField } from './CircleFields';
import {
  type CircleWords,
  MAX_DESCRIPTION_WORDS,
  circleChanges,
  countWords,
  descriptionProblem,
} from './create-circle';
import { type CircleDetail, useCircle, useUpdateCircle } from './queries';

/** Changing a circle I run. Its name stays: people know it by that. */
export function EditCircle({ circleId }: { circleId: string }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const circle = useCircle(circleId);
  if (circle.data) return <Form circle={circle.data} />;
  return (
    <FormScreen title={t('circles.edit.title')}>
      {circle.isError ? (
        <Notice tone="error" message={t(errorKey(circle.error))} />
      ) : (
        <ActivityIndicator color={colors.primary} />
      )}
    </FormScreen>
  );
}

function Form({ circle }: { circle: CircleDetail }) {
  const { radius } = useTheme();
  const { t } = useTranslation();
  const update = useUpdateCircle(circle.id);
  // What it was when the page opened: a reload in between must not look like a change of mine.
  const [before] = useState<CircleWords>(() => ({
    description: circle.description,
    category: circle.category,
    skillId: circle.skill?.id ?? null,
    requiresApproval: circle.requiresApproval,
    showCreator: circle.runBy !== null,
  }));
  const [draft, setDraft] = useState(before);
  const [cover, setCover] = useState<Picture | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const patch = (changes: Partial<CircleWords>) => {
    setDraft((d) => ({ ...d, ...changes }));
    setProblem(null);
  };

  async function chooseCover() {
    try {
      const file = await pickPhoto([4, 3]);
      if (file) setCover(file);
    } catch (e) {
      sayError(e);
    }
  }

  function save() {
    const wrong = descriptionProblem(draft.description);
    if (wrong) return setProblem(wrong);
    const changes = circleChanges(before, draft);
    if (Object.keys(changes).length === 0 && !cover) return router.back();
    update.mutate(
      { changes, cover },
      { onSuccess: () => router.back(), onError: (e) => setProblem(errorKey(e)) },
    );
  }

  const aboutWords = problem?.startsWith('circles.create.description') ? problem : null;
  return (
    <FormScreen
      title={t('circles.edit.title')}
      footer={<Button label={t('common.save')} loading={update.isPending} onPress={save} />}
    >
      <AppText variant="title">{circle.name}</AppText>
      <Image
        source={mediaSource(cover?.uri ?? circle.coverUrl)}
        style={[styles.cover, { borderRadius: radius.lg }]}
        contentFit="cover"
      />
      <Button
        variant="secondary"
        label={t('circles.create.changeCover')}
        onPress={() => void chooseCover()}
      />
      <TextField
        label={t('circles.create.description')}
        value={draft.description}
        onChangeText={(description) => patch({ description })}
        multiline
        hint={t('circles.create.wordCount', {
          count: countWords(draft.description),
          max: MAX_DESCRIPTION_WORDS,
        })}
        error={aboutWords}
      />
      <CategoryChips value={draft.category} onChange={(category) => patch({ category })} />
      <SkillField value={draft.skillId} onChange={(skillId) => patch({ skillId })} />
      <RowGroup>
        <SwitchRow
          title={t('circles.edit.approval')}
          subtitle={t('circles.edit.approvalHint')}
          value={draft.requiresApproval}
          onValueChange={(requiresApproval) => patch({ requiresApproval })}
          last={circle.myStatus !== 'owner'}
        />
        {circle.myStatus === 'owner' ? (
          <SwitchRow
            title={t('circles.create.showCreator')}
            value={draft.showCreator}
            onValueChange={(showCreator) => patch({ showCreator })}
            last
          />
        ) : null}
      </RowGroup>
      {problem && !aboutWords ? <Notice tone="error" message={t(problem)} /> : null}
    </FormScreen>
  );
}

const styles = StyleSheet.create({ cover: { width: '100%', height: 200 } });
