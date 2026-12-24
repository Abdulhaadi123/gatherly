import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import {
  I18nManager,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppModal } from '@/components/ui/AppModal';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { RoundButton } from '@/components/ui/RoundButton';
import { useTheme } from '@/theme/theme';
import { DUELS, GROUP_GAMES, isGroupGame } from './catalog';
import { GameIcon } from './GameIcon';
import { Leaderboard } from './Leaderboard';
import { type Clock, type GameType, useChallenge } from './queries';

interface GamesSheetProps {
  chatId: string;
  /** Two people, or a chat where the first to accept plays and everybody can join a quiz. */
  direct: boolean;
  onClose: () => void;
  /** The challenge stands in the chat now. */
  onSent?: () => void;
}

/** "Challenge a friend": every game with its trophy (leaderboard) and Challenge button. Mount it while open. */
export function GamesSheet({ chatId, direct, onClose, onSent }: GamesSheetProps) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const challenge = useChallenge(chatId);
  const [board, setBoard] = useState<GameType | null>(null);
  const [clockFor, setClockFor] = useState<GameType | null>(null);
  const games = direct ? DUELS : [...GROUP_GAMES, ...DUELS];

  const send = (type: GameType, clock?: Clock) =>
    challenge.mutate(
      { type, clock },
      {
        onSuccess: () => {
          onClose();
          onSent?.();
        },
      },
    );

  return (
    <AppModal
      visible
      animationType="slide"
      transparent
      onRequestClose={board ? () => setBoard(null) : onClose}
    >
      <Pressable
        style={[styles.backdrop, { backgroundColor: colors.overlay }]}
        onPress={onClose}
        accessibilityLabel={t('common.close')}
      />
      <View
        style={[
          styles.sheet,
          {
            maxHeight: height * 0.82,
            marginTop: -radius.xl,
            borderTopLeftRadius: radius.xl,
            borderTopRightRadius: radius.xl,
            backgroundColor: colors.surface,
          },
        ]}
      >
        <View style={[styles.handle, { backgroundColor: colors.border }]} />
        <View style={styles.head}>
          <View style={styles.flex}>
            <AppText variant="label" color="primary">
              {t('games.sheet.label')}
            </AppText>
            <AppText variant="title" accessibilityRole="header">
              {t(direct ? 'games.sheet.title' : 'games.sheet.groupTitle')}
            </AppText>
            <AppText variant="caption" color="textSecondary">
              {t('games.sheet.body')}
            </AppText>
          </View>
          <RoundButton bordered icon="close" label={t('common.close')} onPress={onClose} />
        </View>
        {board ? (
          <View style={styles.head}>
            <RoundButton
              bordered
              icon={I18nManager.isRTL ? 'chevron-forward' : 'chevron-back'}
              label={t('common.back')}
              onPress={() => setBoard(null)}
            />
            <View style={styles.flex}>
              <AppText variant="heading" accessibilityRole="header">
                {t('games.leaderboard.title', { game: t(`games.names.${board}`) })}
              </AppText>
              <AppText variant="caption" color="textSecondary">
                {t(isGroupGame(board) ? 'games.leaderboard.byPoints' : 'games.leaderboard.byWins')}
              </AppText>
            </View>
            <Ionicons name="trophy" size={28} color={colors.accentStar} />
          </View>
        ) : null}

        <ScrollView
          contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 20 }]}
          showsVerticalScrollIndicator={false}
        >
          {board ? (
            <Leaderboard type={board} />
          ) : (
            games.map((type) => (
              <View
                key={type}
                style={[styles.card, { borderColor: colors.border, borderRadius: radius.md }]}
              >
                <View style={styles.row}>
                  <GameIcon type={type} />
                  <View style={styles.flex}>
                    <AppText variant="bodyStrong" numberOfLines={1}>
                      {t(`games.names.${type}`)}
                    </AppText>
                    <AppText variant="caption" color="textSecondary" numberOfLines={2}>
                      {t(`games.taglines.${type}`)}
                    </AppText>
                  </View>
                  <RoundButton
                    bordered
                    icon="trophy-outline"
                    tint={colors.primary}
                    label={t('games.leaderboard.title', { game: t(`games.names.${type}`) })}
                    onPress={() => setBoard(type)}
                  />
                  <Button
                    compact
                    label={t(isGroupGame(type) ? 'games.open' : 'games.challenge')}
                    loading={challenge.isPending && challenge.variables?.type === type}
                    disabled={challenge.isPending}
                    onPress={() =>
                      type === 'CHESS' ? setClockFor(clockFor ? null : type) : send(type)
                    }
                  />
                </View>
                {clockFor === type ? (
                  <View style={styles.row}>
                    {(['blitz', 'rapid'] as const).map((clock) => (
                      <View key={clock} style={styles.flex}>
                        <Button
                          tight
                          variant="tonal"
                          disabled={challenge.isPending}
                          label={t(`games.chess.${clock}`)}
                          onPress={() => send(type, clock)}
                        />
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
            ))
          )}
        </ScrollView>
      </View>
    </AppModal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1 },
  sheet: { paddingTop: 10, gap: 14 },
  handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20 },
  flex: { flex: 1 },
  list: { paddingHorizontal: 16, gap: 10 },
  card: { borderWidth: 1, padding: 10, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
