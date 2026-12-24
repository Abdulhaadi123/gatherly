import { type Href, router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import type { Message } from '@/features/chat/queries';
import { useTheme } from '@/theme/theme';
import { isGroupGame } from './catalog';
import { firstName } from './logic';

type Card = NonNullable<Message['game']>;

export interface Rival {
  name: string;
  photo: string | null;
}

interface GameCardProps {
  card: Card;
  /** I sent the challenge. */
  mine: boolean;
  myId: string | undefined;
  /** The other person, in a chat with one person. */
  rival: Rival | null;
}

/** A game in the chat: who plays, how it stands, and the way in. */
export function GameCard({ card, mine, myId, rival }: GameCardProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const group = isGroupGame(card.type);
  const creator = card.players.find((p) => p.user.id === card.createdById)?.user.displayName ?? '';

  function status(): string {
    if (card.status === 'CANCELLED') return t('games.card.cancelled');
    if (card.status === 'CHALLENGE_OPEN') {
      if (group) return t('games.card.joined', { count: card.playerCount });
      if (!mine) return t('games.card.challenges', { name: firstName(creator) });
      return rival
        ? t('games.card.waiting', { name: firstName(rival.name) })
        : t('games.card.waitingAnyone');
    }
    if (card.status === 'ACTIVE') {
      const turn = card.players.find((p) => p.user.id === card.turnUserId);
      if (!turn) return t('games.card.running');
      return turn.user.id === myId
        ? t('games.card.yourTurn')
        : t('games.card.turn', { name: firstName(turn.user.displayName) });
    }
    const winner = card.players.find((p) => p.result === 'WIN');
    if (!winner) return t('games.card.draw');
    return winner.user.id === myId
      ? t('games.result.won')
      : t('games.card.won', { name: firstName(winner.user.displayName) });
  }

  const open = card.status === 'CHALLENGE_OPEN';
  const faces = card.players.slice(0, 3).map(({ user }) => ({ name: user.displayName, photo: user.photoUrl })); // prettier-ignore
  // The one who is asked has a face too, before they sat down.
  if (open && mine && rival && faces.length === 1) faces.push(rival);
  const action = open
    ? card.joined
      ? 'play'
      : group
        ? 'join'
        : 'accept'
    : !card.joined || card.status === 'CANCELLED'
      ? null
      : card.status === 'ACTIVE'
        ? 'play'
        : 'result';

  return (
    <View style={styles.card}>
      <View style={styles.faces}>
        {faces.map(({ name, photo }, i) => (
          <View
            key={i}
            style={[
              styles.face,
              { borderColor: colors.surface, backgroundColor: colors.surface },
              i > 0 ? styles.over : null,
            ]}
          >
            <Avatar uri={photo} name={name} size={36} />
          </View>
        ))}
      </View>
      <View style={styles.words}>
        <AppText variant="bodyStrong" numberOfLines={1}>
          {t(`games.names.${card.type}`)}
        </AppText>
        <AppText variant="caption" color="textSecondary" numberOfLines={2}>
          {status()}
        </AppText>
      </View>
      {action ? (
        <Button
          compact
          label={t(`games.card.${action}`)}
          onPress={() => router.push(`/games/${card.id}` as Href)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  faces: { flexDirection: 'row' },
  face: { borderWidth: 2, borderRadius: 999 },
  over: { marginStart: -14 },
  words: { flex: 1 },
});
