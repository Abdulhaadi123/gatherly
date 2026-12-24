import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { useTheme } from '@/theme/theme';
import { firstName, rivalOf } from '../logic';
import type { ViewOf } from '../queries';
import type { BoardProps } from './props';

const LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
type Progress = NonNullable<ViewOf<'HANGMAN'>['mine']>;

/** Both set a word for the other and guess at the same time. */
export function Hangman({ game, view, myTurn, play }: BoardProps<'HANGMAN'>) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  const [word, setWord] = useState('');
  const name = firstName(rivalOf(game)?.user.displayName ?? '');

  if (view.phase === 'set_word' || !view.mine) {
    if (view.myWord)
      return (
        <View style={styles.block}>
          <AppText variant="title" align="center" style={styles.spaced}>
            {view.myWord}
          </AppText>
          <AppText color="textSecondary" align="center">
            {t('games.hangman.waiting', { name })}
          </AppText>
        </View>
      );
    return (
      <View style={styles.block}>
        <TextField
          label={t('games.hangman.setWord', { name })}
          hint={t('games.hangman.wordHint')}
          value={word}
          onChangeText={(v) => setWord(v.toUpperCase().replace(/[^A-Z]/g, ''))}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={12}
        />
        <Button
          label={t('games.hangman.useWord')}
          disabled={!myTurn || word.length < 4}
          onPress={() => play({ game: 'HANGMAN', word })}
        />
      </View>
    );
  }

  const { mine, theirs, lives } = view;
  return (
    <View style={styles.block}>
      <Gallows mistakes={mine.mistakes} />
      <View style={styles.word} accessibilityLabel={mine.letters.map((l) => l ?? '_').join(' ')}>
        {mine.letters.map((letter, i) => {
          const missed = mine.done && !!letter && !mine.tried.includes(letter);
          return (
            <View key={i} style={[styles.slot, { borderBottomColor: colors.text }]}>
              <AppText variant="title" color={missed ? 'danger' : 'text'}>
                {letter ?? ' '}
              </AppText>
            </View>
          );
        })}
      </View>
      <AppText variant="caption" color="textSecondary" align="center">
        {mine.done
          ? t(mine.solved ? 'games.hangman.solved' : 'games.hangman.failed')
          : t('games.hangman.left', { count: lives - mine.mistakes })}
      </AppText>
      <View style={styles.keys}>
        {LETTERS.map((letter) => {
          const used = mine.tried.includes(letter);
          const right = used && mine.letters.includes(letter);
          return (
            <Pressable
              key={letter}
              accessibilityRole="button"
              accessibilityLabel={letter}
              accessibilityState={{ disabled: used || !myTurn }}
              disabled={used || !myTurn}
              onPress={() => play({ game: 'HANGMAN', letter })}
              style={({ pressed }) => [
                styles.key,
                {
                  borderRadius: radius.sm,
                  borderColor: colors.border,
                  backgroundColor: right
                    ? colors.successSoft
                    : used
                      ? colors.surfaceMuted
                      : colors.surface,
                  opacity: pressed || (used && !right) ? 0.5 : 1,
                },
              ]}
            >
              <AppText variant="bodyStrong">{letter}</AppText>
            </Pressable>
          );
        })}
      </View>
      {theirs ? (
        <Rival name={name} word={view.myWord ?? ''} progress={theirs} lives={lives} />
      ) : null}
    </View>
  );
}

function Rival({
  name,
  word,
  progress,
  lives,
}: {
  name: string;
  word: string;
  progress: Progress;
  lives: number;
}) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  return (
    <View style={[styles.rival, { backgroundColor: colors.surfaceMuted, borderRadius: radius.md }]}>
      <AppText variant="caption" color="textSecondary">
        {t('games.hangman.rival', { name, word })}
      </AppText>
      <AppText variant="bodyStrong">
        {progress.letters.map((l) => l ?? '_').join(' ')}
        {'   '}
        {progress.mistakes}/{lives}
      </AppText>
    </View>
  );
}

/** One more stroke for every mistake. */
function Gallows({ mistakes }: { mistakes: number }) {
  const { colors } = useTheme();
  const wood = { stroke: colors.textSecondary, strokeWidth: 4, strokeLinecap: 'round' as const };
  const man = { stroke: colors.danger, strokeWidth: 4, strokeLinecap: 'round' as const };
  return (
    <Svg width={150} height={130} viewBox="0 0 150 130" style={styles.gallows}>
      <Line x1={20} y1={125} x2={90} y2={125} {...wood} />
      <Line x1={40} y1={125} x2={40} y2={8} {...wood} />
      <Line x1={40} y1={8} x2={105} y2={8} {...wood} />
      <Line x1={105} y1={8} x2={105} y2={22} {...wood} />
      {mistakes > 0 ? <Circle cx={105} cy={35} r={13} fill="none" {...man} /> : null}
      {mistakes > 1 ? <Line x1={105} y1={48} x2={105} y2={86} {...man} /> : null}
      {mistakes > 2 ? <Line x1={105} y1={58} x2={86} y2={72} {...man} /> : null}
      {mistakes > 3 ? <Line x1={105} y1={58} x2={124} y2={72} {...man} /> : null}
      {mistakes > 4 ? <Line x1={105} y1={86} x2={90} y2={110} {...man} /> : null}
      {mistakes > 5 ? <Line x1={105} y1={86} x2={120} y2={110} {...man} /> : null}
    </Svg>
  );
}

const styles = StyleSheet.create({
  block: { gap: 14 },
  spaced: { letterSpacing: 6 },
  gallows: { alignSelf: 'center' },
  word: { flexDirection: 'row', direction: 'ltr', justifyContent: 'center', gap: 6 },
  slot: { minWidth: 22, alignItems: 'center', borderBottomWidth: 3 },
  keys: {
    flexDirection: 'row',
    direction: 'ltr',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 6,
  },
  key: { width: 42, height: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  rival: { padding: 12, gap: 2 },
});
