import Ionicons from '@expo/vector-icons/Ionicons';
import { type Href, router } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useTheme } from '@/theme/theme';
import { Board } from './boards';
import { Standings } from './boards/rounds';
import { isGroupGame } from './catalog';
import { firstName, rivalOf } from './logic';
import { PlayerStrip } from './PlayerStrip';
import { type Clock, type Game, type GameMove, useChallenge, usePlay, useResign } from './queries';
import { toChat } from './shared';

/** What stands around the board: header, players, hints and buttons. */
const AROUND = 380;

/** The board with its players above it, and the result once it is over. */
export function Table({ game, seenAt }: { game: Game; seenAt: number }) {
  const { t } = useTranslation();
  const { layout } = useTheme();
  const window = useWindowDimensions();
  const move = usePlay(game.id);
  const resign = useResign(game.id);
  const [asking, setAsking] = useState(false);
  const { mutate } = move;
  const play = useCallback((next: GameMove) => mutate(next), [mutate]);
  const duel = !isGroupGame(game.type);
  const running = game.status === 'ACTIVE';
  const seat = game.mySeat!;
  const only = duel && game.active.length === 1 ? game.active[0] : null;
  const rival = firstName(rivalOf(game)?.user.displayName ?? '');

  return (
    <View style={styles.table}>
      {duel ? <PlayerStrip game={game} view={game.view!} seenAt={seenAt} /> : null}
      {running ? null : <Result game={game} />}
      {running && only !== null && game.type !== 'DRAW_AND_GUESS' ? (
        <AppText
          variant="bodyStrong"
          color={only === seat ? 'primary' : 'textSecondary'}
          align="center"
        >
          {only === seat ? t('games.screen.yourTurn') : t('games.card.turn', { name: rival })}
        </AppText>
      ) : null}
      <Board
        game={game}
        view={game.view!}
        seat={seat}
        myTurn={running && game.active.includes(seat) && !move.isPending}
        width={window.width - layout.screenPadding * 2}
        height={Math.max(300, window.height - AROUND)}
        seenAt={seenAt}
        play={play}
      />
      {running && duel ? (
        <Button
          compact
          variant="plain"
          label={t('games.screen.resign')}
          onPress={() => setAsking(true)}
        />
      ) : null}
      {asking ? (
        <ConfirmDialog
          title={t('games.screen.resignTitle')}
          body={t('games.screen.resignBody', { name: rival })}
          action={t('games.screen.resign')}
          onCancel={() => setAsking(false)}
          onConfirm={() => {
            setAsking(false);
            resign.mutate();
          }}
        />
      ) : null}
    </View>
  );
}

/** Which sentence says how it ended, seen from my side. */
function why(game: Game): string {
  const reason = game.outcome!.reason;
  const won = game.players.find((p) => p.result === 'WIN');
  if (reason === 'resigned' && won?.seat !== game.mySeat) return 'iResigned';
  // "Most points" explains a win; without a winner everybody had the same.
  return !won && reason.startsWith('most_') ? 'even' : reason;
}

export function Result({ game }: { game: Game }) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  const again = useChallenge(game.conversationId);
  const me = game.players.find((p) => p.seat === game.mySeat);
  const winner = game.players.find((p) => p.result === 'WIN');
  const group = isGroupGame(game.type);
  const title =
    me?.result === 'WIN'
      ? t('games.result.won')
      : winner
        ? t('games.result.lost', { name: firstName(winner.user.displayName) })
        : t('games.result.draw');
  return (
    <View style={[styles.result, { backgroundColor: colors.primarySoft, borderRadius: radius.lg }]}>
      <Ionicons
        name={me?.result === 'WIN' ? 'trophy' : winner ? 'ribbon-outline' : 'git-compare-outline'}
        size={36}
        color={me?.result === 'WIN' ? colors.accentStar : colors.primary}
      />
      <AppText variant="title" align="center">
        {title}
      </AppText>
      {game.outcome ? (
        <AppText color="textSecondary" align="center">
          {t(`games.reasons.${why(game)}`, { defaultValue: '' })}
        </AppText>
      ) : null}
      {group && game.view === null ? (
        <Standings game={game} scores={game.players.map((p) => p.score)} seat={game.mySeat ?? 0} />
      ) : null}
      <View style={styles.wide}>
        <Button
          label={t('games.result.again')}
          loading={again.isPending}
          onPress={() =>
            again.mutate(
              { type: game.type, clock: (game.clock as Clock | null) ?? undefined },
              {
                onSuccess: ({ game: next }) => next && router.replace(`/games/${next.id}` as Href),
              },
            )
          }
        />
        <Button variant="secondary" label={t('games.screen.toChat')} onPress={() => toChat(game)} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wide: { alignSelf: 'stretch', gap: 10 },
  table: { gap: 12 },
  result: { padding: 18, gap: 8, alignItems: 'center' },
});
