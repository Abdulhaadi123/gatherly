import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { RoundButton } from '@/components/ui/RoundButton';
import { errorKey } from '@/features/auth/errors';
import { prefs, usePrefs } from '@/lib/prefs';
import { useTheme } from '@/theme/theme';
import { Lobby, Waiting } from './BeforeGame';
import { isGroupGame } from './catalog';
import { GameIcon } from './GameIcon';
import { firstName, rivalOf } from './logic';
import { type Game, useGame } from './queries';
import { toChat, useAsked } from './shared';
import { playSound } from './sounds';
import { Result, Table } from './Table';

/** Boards that are played by dragging: the page must not scroll under the finger. */
const DRAGGED: Game['type'][] = ['EIGHT_BALL_POOL', 'BULLSEYE', 'KNOCKOUT', 'DRAW_AND_GUESS'];

/** One game from the challenge to the result. */
export function GameScreen({ gameId }: { gameId: string }) {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const query = useGame(gameId);
  const game = query.data;
  useGameSounds(game);

  const root = [styles.root, { backgroundColor: colors.background, paddingTop: insets.top }];
  if (!game)
    return (
      <View style={root}>
        <View style={styles.header}>
          <RoundButton icon="close" label={t('common.close')} onPress={close} />
        </View>
        {query.isError ? (
          <Notice tone="error" message={t(errorKey(query.error))} />
        ) : (
          <ActivityIndicator color={colors.primary} style={styles.spinner} />
        )}
      </View>
    );

  const playing = game.view !== null && game.mySeat !== null;
  return (
    <KeyboardAvoidingView style={root} behavior="padding">
      <Header game={game} />
      <ScrollView
        scrollEnabled={!(game.status === 'ACTIVE' && DRAGGED.includes(game.type))}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.body,
          { paddingHorizontal: layout.screenPadding, paddingBottom: insets.bottom + 24 },
        ]}
      >
        {game.status === 'CHALLENGE_OPEN' ? (
          isGroupGame(game.type) ? (
            <Lobby game={game} />
          ) : (
            <Waiting game={game} />
          )
        ) : game.status === 'CANCELLED' ? (
          <Message game={game} text={t('games.screen.cancelled')} />
        ) : playing ? (
          <Table game={game} seenAt={query.dataUpdatedAt} />
        ) : game.status === 'FINISHED' && game.mySeat !== null ? (
          <Result game={game} />
        ) : (
          <Message game={game} text={t('games.screen.watching')} />
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const close = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)'));

function Header({ game }: { game: Game }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const { gameSounds } = usePrefs();
  const asked = useAsked(game);
  const rival = asked?.name ?? rivalOf(game)?.user.displayName;
  const group = isGroupGame(game.type);
  const faces = game.players.slice(0, 2).map(({ user }) => ({ name: user.displayName, photo: user.photoUrl })); // prettier-ignore
  if (asked) faces.push(asked);
  return (
    <View
      style={[styles.header, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}
    >
      <RoundButton bordered icon="close" label={t('common.close')} onPress={close} />
      <View style={styles.faces}>
        {faces.map(({ name, photo }, i) => (
          <View key={i} style={i > 0 ? styles.over : null}>
            <Avatar uri={photo} name={name} size={34} />
          </View>
        ))}
      </View>
      <View style={styles.flex}>
        <AppText variant="label" color="textSecondary" numberOfLines={1}>
          {group || !rival
            ? t('games.screen.group')
            : t('games.screen.with', { name: firstName(rival) })}
        </AppText>
        <AppText variant="heading" numberOfLines={1} accessibilityRole="header">
          {t(`games.names.${game.type}`)}
        </AppText>
      </View>
      <RoundButton
        bordered
        icon="chatbubble-ellipses-outline"
        label={t('games.screen.toChat')}
        onPress={() => toChat(game)}
      />
      <RoundButton
        bordered
        icon={gameSounds ? 'volume-high-outline' : 'volume-mute-outline'}
        label={t(gameSounds ? 'games.screen.soundOff' : 'games.screen.soundOn')}
        onPress={() => void prefs.set({ gameSounds: !gameSounds })}
      />
    </View>
  );
}

function Message({ game, text }: { game: Game; text: string }) {
  const { t } = useTranslation();
  return (
    <View style={styles.centre}>
      <GameIcon type={game.type} size={84} />
      <AppText align="center">{text}</AppText>
      <View style={styles.wide}>
        <Button variant="secondary" label={t('games.screen.toChat')} onPress={() => toChat(game)} />
      </View>
    </View>
  );
}

/** A sound for every change on the board, and one for the end. Nothing for what was there on opening. */
function useGameSounds(game: Game | undefined): void {
  const heard = useRef<number | null>(null);
  useEffect(() => {
    if (!game) return;
    const before = heard.current;
    heard.current = game.version;
    if (before === null || before === game.version) return;
    const me = game.players.find((p) => p.seat === game.mySeat);
    if (game.status === 'FINISHED') playSound(me?.result === 'LOSS' ? 'lose' : 'win');
    else if (game.status === 'ACTIVE' && game.type !== 'DRAW_AND_GUESS')
      playSound(game.type === 'LUDO' && game.view?.game === 'LUDO' && game.view.last?.token == null ? 'roll' : 'move'); // prettier-ignore
  }, [game]);
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  spinner: { margin: 40 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  faces: { flexDirection: 'row' },
  over: { marginStart: -12 },
  flex: { flex: 1 },
  body: { paddingTop: 6, flexGrow: 1 },
  centre: { alignItems: 'center', gap: 16, paddingTop: 24 },
  wide: { alignSelf: 'stretch', gap: 10 },
});
