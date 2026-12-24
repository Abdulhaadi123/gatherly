import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { useTheme } from '@/theme/theme';
import { useCountdown } from './boards/props';
import { seatColour } from './catalog';
import { chessTime, firstName } from './logic';
import type { Game, GameView } from './queries';

/** What stands beside a name: points, boxes, tokens at home. */
function scoreOf(view: GameView, seat: number): number | null {
  switch (view.game) {
    case 'BULLSEYE':
    case 'DRAW_AND_GUESS':
    case 'SCRABBLE':
      return view.scores[seat] ?? 0;
    case 'DOTS_AND_BOXES':
      return view.boxes.filter((owner) => owner === seat).length;
    case 'KNOCKOUT':
      return view.pucks.filter((p) => p.id % 2 === seat).length;
    case 'LUDO':
      return view.tokens[seat]?.filter((steps) => steps === 56).length ?? 0;
    case 'SEQUENCE':
      return view.rows.filter((r) => r.seat === seat).length;
    default:
      return null;
  }
}

/** The two players of a duel: their colour, their score, and whose move it is. */
export function PlayerStrip({
  game,
  view,
  seenAt,
}: {
  game: Game;
  view: GameView;
  seenAt: number;
}) {
  return (
    <View style={styles.row}>
      {[...game.players]
        // Me first, whichever seat I have.
        .sort((a, b) => Number(b.seat === game.mySeat) - Number(a.seat === game.mySeat))
        .map((player) => (
          <Player key={player.seat} game={game} view={view} player={player} seenAt={seenAt} />
        ))}
    </View>
  );
}

function Player({
  game,
  view,
  player,
  seenAt,
}: {
  game: Game;
  view: GameView;
  player: Game['players'][number];
  seenAt: number;
}) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  const active = game.active.includes(player.seat);
  const score = scoreOf(view, player.seat);
  const clock = view.game === 'CHESS' ? view : null;
  const left = useCountdown(
    clock ? (clock.left[player.seat] ?? 0) : null,
    seenAt,
    !!clock?.running && active,
  );
  return (
    <View
      style={[
        styles.player,
        {
          borderRadius: radius.md,
          backgroundColor: colors.surface,
          borderColor: active ? seatColour(player.seat) : colors.border,
        },
      ]}
    >
      <Avatar uri={player.user.photoUrl} name={player.user.displayName} size={34} />
      <View style={styles.flex}>
        <AppText variant="caption" numberOfLines={1}>
          {player.seat === game.mySeat ? t('games.you') : firstName(player.user.displayName)}
        </AppText>
        <View style={[styles.colour, { backgroundColor: seatColour(player.seat) }]} />
      </View>
      {clock ? (
        <AppText variant="heading" color={left < 30_000 && clock.running ? 'danger' : 'text'}>
          {chessTime(left)}
        </AppText>
      ) : score === null ? null : (
        <AppText variant="heading">{score}</AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10 },
  player: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 8,
    borderWidth: 2,
  },
  flex: { flex: 1, gap: 4 },
  colour: { width: 26, height: 5, borderRadius: 3 },
});
