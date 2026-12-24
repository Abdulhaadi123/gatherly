import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/theme/theme';
import type { BoardProps } from './props';
import { RoundBar, Standings } from './rounds';
import { usePick } from './words';

export function TriviaNight({
  game,
  view,
  seat,
  myTurn,
  seenAt,
  play,
}: BoardProps<'TRIVIA_NIGHT'>) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  const pick = usePick();
  if (!view.question) return <Standings game={game} scores={view.scores} seat={seat} />;

  return (
    <View style={styles.block}>
      <RoundBar {...view} seenAt={seenAt} />
      <AppText variant="title" align="center">
        {pick(view.question)}
      </AppText>
      <View style={styles.answers}>
        {view.answers.map((answer, choice) => {
          const right = view.right === choice;
          const mine = view.myChoice === choice;
          const wrong = mine && view.right !== null && !right;
          return (
            <Pressable
              key={choice}
              accessibilityRole="button"
              accessibilityState={{ selected: mine, disabled: !myTurn }}
              disabled={!myTurn}
              onPress={() => play({ game: 'TRIVIA_NIGHT', round: view.round, choice })}
              style={({ pressed }) => [
                styles.answer,
                {
                  borderRadius: radius.md,
                  opacity: pressed ? 0.7 : 1,
                  borderColor: right
                    ? colors.success
                    : wrong
                      ? colors.danger
                      : mine
                        ? colors.primary
                        : colors.border,
                  backgroundColor: right
                    ? colors.successSoft
                    : wrong
                      ? colors.dangerSoft
                      : mine
                        ? colors.primarySoft
                        : colors.surface,
                },
              ]}
            >
              <AppText variant="bodyStrong" style={styles.flex}>
                {pick(answer)}
              </AppText>
              {right ? <Ionicons name="checkmark-circle" size={22} color={colors.success} /> : null}
              {wrong ? <Ionicons name="close-circle" size={22} color={colors.danger} /> : null}
            </Pressable>
          );
        })}
      </View>
      <AppText color="textSecondary" align="center">
        {view.open
          ? view.myChoice === null
            ? ''
            : t('games.trivia.sent')
          : view.myPoints > 0
            ? t('games.trivia.right', { points: view.myPoints })
            : t(view.myChoice === null ? 'games.trivia.late' : 'games.trivia.wrong')}
      </AppText>
      {view.open ? null : <Standings game={game} scores={view.scores} seat={seat} />}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 16 },
  answers: { gap: 10 },
  answer: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    paddingHorizontal: 16,
    borderWidth: 2,
  },
  flex: { flex: 1 },
});
