import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { ChoiceSheet } from '@/components/ui/ChoiceSheet';
import { TextField } from '@/components/ui/TextField';
import { useTheme } from '@/theme/theme';
import type { Draft } from './edit-form';
import { usePromptQuestions } from './queries';

const MAX_PROMPTS = 3;

interface PromptsEditorProps {
  prompts: Draft['prompts'];
  onChange: (prompts: Draft['prompts']) => void;
}

/** Up to three answered questions, and one button to add the next. */
export function PromptsEditor({ prompts, onChange }: PromptsEditorProps) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const questions = usePromptQuestions();
  /** Which answer is having its question picked; `prompts.length` is a new one. */
  const [picking, setPicking] = useState<number | null>(null);
  const taken = prompts.map((p) => p.questionId);
  const textOf = (id: string) => questions.data?.find((q) => q.id === id)?.text ?? '…';

  function choose(index: number, questionId: string) {
    const next = [...prompts];
    next[index] = { questionId, answer: next[index]?.answer ?? '' };
    onChange(next);
  }

  return (
    <>
      {prompts.map((prompt, index) => (
        <Card key={prompt.questionId} style={styles.card}>
          <View style={styles.head}>
            <Pressable
              accessibilityRole="button"
              onPress={() => setPicking(index)}
              style={styles.flex}
            >
              <AppText variant="bodyStrong">{textOf(prompt.questionId)}</AppText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('edit.removePrompt')}
              hitSlop={12}
              onPress={() => onChange(prompts.filter((_, i) => i !== index))}
            >
              <Ionicons name="close" size={20} color={colors.textSecondary} />
            </Pressable>
          </View>
          <TextField
            label={t('edit.yourAnswer')}
            hideLabel
            placeholder={t('edit.yourAnswer')}
            value={prompt.answer}
            onChangeText={(answer) =>
              onChange(prompts.map((p, i) => (i === index ? { ...p, answer } : p)))
            }
            maxLength={200}
            counter
          />
        </Card>
      ))}
      {prompts.length < MAX_PROMPTS ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => setPicking(prompts.length)}
          style={[
            styles.add,
            {
              borderRadius: radius.lg,
              borderColor: colors.primary,
              backgroundColor: colors.primarySoft,
            },
          ]}
        >
          <Ionicons name="add-circle-outline" size={20} color={colors.primary} />
          <AppText variant="bodyStrong" color="primary">
            {t('edit.addStarter')}
          </AppText>
        </Pressable>
      ) : null}

      <ChoiceSheet
        visible={picking !== null}
        title={t('edit.chooseQuestion')}
        options={(questions.data ?? [])
          .filter((q) => q.id === prompts[picking ?? -1]?.questionId || !taken.includes(q.id))
          .map((q) => ({ id: q.id, label: q.text }))}
        selected={prompts[picking ?? -1] ? [prompts[picking ?? -1]!.questionId] : []}
        max={1}
        onChange={([questionId]) => {
          if (picking !== null && questionId) choose(picking, questionId);
        }}
        onClose={() => setPicking(null)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  add: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 52,
    borderWidth: 1,
    borderStyle: 'dashed',
  },
});
