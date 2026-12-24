import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { TextField } from '@/components/ui/TextField';
import { SwitchRow } from '@/components/ui/rows';
import { cleanOptions, MAX_POLL_OPTION_LENGTH, MAX_POLL_OPTIONS } from '@/features/posts/logic';
import { useTheme } from '@/theme/theme';
import { AppModal } from '@/components/ui/AppModal';

interface PollSheetProps {
  visible: boolean;
  onClose: () => void;
  onSubmit: (question: string, options: string[], allowMultiple: boolean) => void;
}

/** A question and its choices, to send into a chat. */
export function PollSheet({ visible, onClose, onSubmit }: PollSheetProps) {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);
  const [allowMultiple, setMultiple] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  function submit() {
    const choices = cleanOptions(options);
    if (!question.trim()) return setProblem('chat.poll.question');
    if (choices.length < 2) return setProblem('posts.compose.pollNeedsTwo');
    if (new Set(choices.map((o) => o.toLowerCase())).size !== choices.length)
      return setProblem('posts.compose.pollDuplicates');
    onSubmit(question.trim(), choices, allowMultiple);
    setQuestion('');
    setOptions(['', '']);
    setProblem(null);
  }

  return (
    <AppModal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
        <ScreenHeader close title={t('chat.poll.title')} onBack={onClose} />
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingHorizontal: layout.screenPadding, paddingBottom: insets.bottom + 24 },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          <TextField
            label={t('chat.poll.ask')}
            value={question}
            onChangeText={setQuestion}
            maxLength={200}
          />
          {options.map((option, index) => (
            <TextField
              key={index}
              label={t('posts.compose.option', { number: index + 1 })}
              value={option}
              onChangeText={(value) =>
                setOptions((all) => all.map((o, i) => (i === index ? value : o)))
              }
              maxLength={MAX_POLL_OPTION_LENGTH}
            />
          ))}
          {options.length < MAX_POLL_OPTIONS ? (
            <Button
              variant="secondary"
              label={t('posts.compose.addOption')}
              onPress={() => setOptions((all) => [...all, ''])}
            />
          ) : null}
          <SwitchRow
            title={t('posts.compose.multipleChoice')}
            value={allowMultiple}
            onValueChange={setMultiple}
            last
          />
          {problem ? <Notice tone="error" message={t(problem)} /> : null}
          <Button label={t('chat.send')} onPress={submit} />
        </ScrollView>
      </View>
    </AppModal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { gap: 12 },
});
