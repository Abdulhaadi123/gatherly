import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { share } from '@/features/posts/logic';
import { useTheme } from '@/theme/theme';
import type { BoardProps } from './props';
import { RoundBar, Standings } from './rounds';
import { usePick } from './words';

/** Say what you think, then guess what most people here think. */
export function HotTakes({ game, view, seat, myTurn, seenAt, play }: BoardProps<'HOT_TAKES'>) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  const pick = usePick();
  const [opinion, setOpinion] = useState<{ round: number; agree: boolean } | null>(null);
  if (!view.take) return <Standings game={game} scores={view.scores} seat={seat} />;

  const agree = opinion?.round === view.round ? opinion.agree : null;
  const { result } = view;
  const total = result ? result.agree + result.disagree : 0;
  return (
    <View style={styles.block}>
      <RoundBar {...view} seenAt={seenAt} />
      <View style={[styles.take, { backgroundColor: colors.primarySoft, borderRadius: radius.lg }]}>
        <AppText variant="title" align="center">
          {pick(view.take)}
        </AppText>
      </View>
      {myTurn && agree === null ? (
        <View style={styles.row}>
          <Choice
            label={t('games.takes.agree')}
            onPress={() => setOpinion({ round: view.round, agree: true })}
          />
          <Choice
            label={t('games.takes.disagree')}
            onPress={() => setOpinion({ round: view.round, agree: false })}
          />
        </View>
      ) : null}
      {myTurn && agree !== null ? (
        <>
          <AppText variant="bodyStrong" align="center">
            {t('games.takes.most')}
          </AppText>
          <View style={styles.row}>
            {[true, false].map((guess) => (
              <Choice
                key={String(guess)}
                label={t(guess ? 'games.takes.theyAgree' : 'games.takes.theyDisagree')}
                onPress={() => play({ game: 'HOT_TAKES', round: view.round, agree, guess })}
              />
            ))}
          </View>
        </>
      ) : null}
      {view.open && view.mine ? (
        <AppText color="textSecondary" align="center">
          {t('games.trivia.sent')}
        </AppText>
      ) : null}
      {result ? (
        <>
          <View style={[styles.split, { backgroundColor: colors.tilePeach }]}>
            <View
              style={{ width: `${share(result.agree, total)}%`, backgroundColor: colors.tileMint }}
            />
          </View>
          <View style={styles.row}>
            <AppText variant="bodyStrong" style={styles.flex}>
              {t('games.takes.agree')} · {result.agree}
            </AppText>
            <AppText variant="bodyStrong">
              {t('games.takes.disagree')} · {result.disagree}
            </AppText>
          </View>
          <AppText color="textSecondary" align="center">
            {result.points > 0
              ? t('games.trivia.right', { points: result.points })
              : t(view.mine ? 'games.takes.wrong' : 'games.trivia.late')}
          </AppText>
          <Standings game={game} scores={view.scores} seat={seat} />
        </>
      ) : null}
    </View>
  );
}

const Choice = ({ label, onPress }: { label: string; onPress: () => void }) => (
  <View style={styles.flex}>
    <Button tight variant="outlined" label={label} onPress={onPress} />
  </View>
);

const styles = StyleSheet.create({
  block: { gap: 16 },
  take: { padding: 24, minHeight: 130, justifyContent: 'center' },
  row: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  split: { flexDirection: 'row', height: 16, borderRadius: 8, overflow: 'hidden' },
});
