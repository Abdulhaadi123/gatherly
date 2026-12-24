import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { useTheme } from '@/theme/theme';
import { GameIcon } from './GameIcon';
import { firstName } from './logic';
import { type Clock, type Game, useCancelGame, useJoinGame, useStartGame } from './queries';
import { toChat, useAsked } from './shared';

/** A challenge that nobody has accepted yet, seen from either side. */
export function Waiting({ game }: { game: Game }) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  const join = useJoinGame(game.id);
  const cancel = useCancelGame(game.id);
  const creator = game.players.find((p) => p.user.id === game.createdById);
  const mine = game.mySeat !== null;
  const asked = useAsked(game);
  return (
    <View style={[styles.centre, styles.middle]}>
      <GameIcon type={game.type} size={84} />
      <AppText variant="label" color="textSecondary">
        {t(`games.names.${game.type}`)}
        {game.clock ? ` · ${t(`games.chess.${game.clock as Clock}`)}` : ''}
      </AppText>
      <View style={styles.versus}>
        <Face name={creator?.user.displayName ?? ''} photo={creator?.user.photoUrl} you={mine} />
        <View style={[styles.vs, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <AppText variant="bodyStrong" style={{ color: colors.accentStar }}>
            VS
          </AppText>
        </View>
        {asked ? (
          <Face name={asked.name} photo={asked.photo} you={false} />
        ) : mine ? (
          <View style={styles.face}>
            <View style={[styles.empty, { borderColor: colors.border }]}>
              <Ionicons name="hourglass-outline" size={28} color={colors.textSecondary} />
            </View>
            <AppText variant="bodyStrong">…</AppText>
          </View>
        ) : (
          <Face name="" you />
        )}
      </View>
      <AppText variant="title" align="center">
        {mine
          ? asked
            ? t('games.card.waiting', { name: firstName(asked.name) })
            : t('games.card.waitingAnyone')
          : t('games.screen.challenged', { name: firstName(creator?.user.displayName ?? '') })}
      </AppText>
      <AppText color="textSecondary" align="center">
        {asked
          ? t('games.screen.notified', { name: asked.name })
          : t(mine ? 'games.screen.waitingBody' : 'games.screen.challengedBody')}
      </AppText>
      <View
        style={[
          styles.goal,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderRadius: radius.md,
          },
        ]}
      >
        <Ionicons name="trophy-outline" size={18} color={colors.accentStar} />
        <AppText variant="bodyStrong" color="textSecondary" style={styles.shrink}>
          {t(`games.goals.${game.type}`)}
        </AppText>
      </View>
      <View style={styles.wide}>
        {mine ? null : (
          <Button
            label={t('games.screen.accept')}
            loading={join.isPending}
            onPress={() => join.mutate()}
          />
        )}
        <View style={mine ? styles.own : null}>
          <Button
            variant="secondary"
            icon="chatbubble-ellipses-outline"
            label={t('games.screen.toChat')}
            onPress={() => toChat(game)}
          />
        </View>
        <Button
          variant="plain"
          label={t(mine ? 'games.screen.takeBack' : 'games.screen.decline')}
          disabled={cancel.isPending}
          onPress={() => cancel.mutate(undefined, { onSuccess: () => toChat(game) })}
        />
      </View>
    </View>
  );
}

function Face({ name, photo, you }: { name: string; photo?: string | null; you: boolean }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  return (
    <View style={styles.face}>
      {name ? (
        <Avatar uri={photo} name={name} size={84} />
      ) : (
        <View style={[styles.empty, { borderColor: colors.border }]}>
          <Ionicons name="person-outline" size={32} color={colors.textSecondary} />
        </View>
      )}
      <AppText variant="bodyStrong" numberOfLines={1}>
        {you ? t('games.you') : firstName(name)}
      </AppText>
    </View>
  );
}

/** A game for the whole chat before it starts: who is in, and the start button of its host. */
export function Lobby({ game }: { game: Game }) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  const join = useJoinGame(game.id);
  const start = useStartGame(game.id);
  const cancel = useCancelGame(game.id);
  const joined = game.mySeat !== null;
  const host = joined && game.players.find((p) => p.seat === game.mySeat)?.user.id === game.createdById; // prettier-ignore
  const missing = game.minPlayers - game.players.length;
  return (
    <View style={styles.centre}>
      <GameIcon type={game.type} size={84} />
      <AppText variant="title" align="center">
        {t('games.lobby.title', { count: game.players.length })}
      </AppText>
      <AppText color="textSecondary" align="center">
        {t(`games.goals.${game.type}`)}
      </AppText>
      <View style={styles.crowd}>
        {game.players.map(({ user, seat }) => (
          <View key={user.id} style={styles.guest}>
            <Avatar uri={user.photoUrl} name={user.displayName} size={52} />
            <AppText variant="small" numberOfLines={1}>
              {seat === game.mySeat ? t('games.you') : firstName(user.displayName)}
            </AppText>
          </View>
        ))}
      </View>
      <View
        style={[
          styles.goal,
          {
            borderColor: colors.primarySoft,
            backgroundColor: colors.primarySoft,
            borderRadius: radius.md,
          },
        ]}
      >
        <AppText variant="caption" color="primary" align="center" style={styles.shrink}>
          {missing > 0
            ? t('games.lobby.missing', { count: missing })
            : t(host ? 'games.lobby.ready' : 'games.lobby.waitHost')}
        </AppText>
      </View>
      <View style={styles.wide}>
        {host ? (
          <Button
            label={t('games.lobby.start')}
            disabled={missing > 0}
            loading={start.isPending}
            onPress={() => start.mutate()}
          />
        ) : joined ? null : (
          <Button
            label={t('games.lobby.join')}
            loading={join.isPending}
            onPress={() => join.mutate()}
          />
        )}
        <Button variant="secondary" label={t('games.screen.toChat')} onPress={() => toChat(game)} />
        {joined ? (
          <Button
            variant="plain"
            label={t(host ? 'games.lobby.close' : 'games.lobby.leave')}
            disabled={cancel.isPending}
            onPress={() => cancel.mutate(undefined, { onSuccess: () => toChat(game) })}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shrink: { flexShrink: 1 },
  centre: { alignItems: 'center', gap: 16, paddingTop: 24 },
  middle: { flexGrow: 1, justifyContent: 'center', paddingBottom: 40 },
  /** As wide as its words, in a column that stretches. */
  own: { alignSelf: 'center' },
  vs: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 1,
    // Beside the faces, not beside the names under them.
    marginBottom: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  versus: { flexDirection: 'row', alignItems: 'center', gap: 22 },
  face: { alignItems: 'center', gap: 8, width: 96 },
  empty: {
    width: 84,
    height: 84,
    borderRadius: 42,
    borderWidth: 2,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  goal: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderWidth: 1 },
  wide: { alignSelf: 'stretch', gap: 10 },
  crowd: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 12 },
  guest: { width: 64, alignItems: 'center', gap: 4 },
});
