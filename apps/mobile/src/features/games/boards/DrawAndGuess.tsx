import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Svg, { Path } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { useTheme } from '@/theme/theme';
import { encodeStroke, firstName, strokePath } from '../logic';
import { type BoardProps, useCountdown } from './props';
import { usePick } from './words';

const COLOURS = ['#16141C', '#D92D20', '#EA6A0A', '#F2B705', '#15803D', '#0EA5C6', '#1D4ED8', '#7C3AED', '#DB2777', '#8B5E34']; // prettier-ignore
const WIDTHS = [3, 7, 14];

interface Stroke {
  colour: number;
  width: number;
  points: string;
}

export function DrawAndGuess({
  game,
  view,
  seat,
  width,
  height,
  seenAt,
  play,
}: BoardProps<'DRAW_AND_GUESS'>) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  const pick = usePick();
  const [colour, setColour] = useState(0);
  const [thick, setThick] = useState(2);
  const [guess, setGuess] = useState('');
  const left = useCountdown(view.msLeft, seenAt, view.phase === 'draw');
  const drawing = view.drawer === seat;
  const running = game.status === 'ACTIVE';
  const drawer = firstName(
    game.players.find((p) => p.seat === view.drawer)?.user.displayName ?? '',
  );

  // This screen is open: say so, once a round, and the round begins when both have.
  const said = useRef(-1);
  const waiting = running && view.phase === 'ready' && !view.ready[seat];
  useEffect(() => {
    if (!waiting || said.current === view.round) return;
    said.current = view.round;
    play({ game: 'DRAW_AND_GUESS', ready: true });
  }, [waiting, view.round, play]);

  function sendGuess() {
    const text = guess.trim();
    if (!text) return;
    setGuess('');
    play({ game: 'DRAW_AND_GUESS', guess: text });
  }

  const hint = view.hint && pick({ en: blanks(view.hint.en), ar: blanks(view.hint.ar) });
  const line =
    view.phase === 'ready'
      ? t('games.draw.waiting')
      : view.phase === 'choose'
        ? t(drawing ? 'games.draw.choose' : 'games.draw.choosing', { name: drawer })
        : view.phase === 'show' || !running
          ? t(view.solved ? 'games.draw.solved' : 'games.draw.missed', {
              word: view.word ? pick(view.word) : '',
            })
          : drawing
            ? t('games.draw.draw', { word: view.word ? pick(view.word) : '' })
            : (hint ?? '');

  return (
    <View style={styles.block}>
      <View style={styles.top}>
        <AppText variant="caption" color="textSecondary">
          {t('games.board.round', { n: view.round + 1, of: view.rounds })}
        </AppText>
        {view.phase === 'draw' ? (
          <AppText variant="bodyStrong" color={left < 10_000 ? 'danger' : 'text'}>
            {Math.ceil(left / 1000)}
          </AppText>
        ) : null}
      </View>
      <AppText variant="heading" align="center">
        {line}
      </AppText>

      {view.phase === 'choose' && drawing ? (
        <View style={styles.choices}>
          {view.choices.map((word, i) => (
            <Button
              key={word.en}
              variant="tonal"
              label={pick(word)}
              onPress={() => play({ game: 'DRAW_AND_GUESS', choose: i })}
            />
          ))}
        </View>
      ) : null}

      {view.phase === 'draw' || view.phase === 'show' ? (
        <Canvas
          key={view.round}
          size={Math.min(width, height, 420)}
          strokes={view.strokes}
          brush={drawing && view.phase === 'draw' ? { colour, width: thick } : null}
          onStroke={(stroke) => play({ game: 'DRAW_AND_GUESS', stroke })}
        />
      ) : null}

      {view.phase === 'draw' && drawing ? (
        <View style={styles.tools}>
          {COLOURS.map((c, i) => (
            <Pressable
              key={c}
              accessibilityRole="radio"
              accessibilityLabel={t('games.draw.colour', { n: i + 1 })}
              accessibilityState={{ checked: colour === i }}
              hitSlop={4}
              onPress={() => setColour(i)}
              style={[
                styles.colour,
                { backgroundColor: c, borderColor: colour === i ? colors.primary : colors.surface },
              ]}
            />
          ))}
          {WIDTHS.map((w, i) => (
            <Pressable
              key={w}
              accessibilityRole="radio"
              accessibilityLabel={t('games.draw.width', { n: i + 1 })}
              accessibilityState={{ checked: thick === i + 1 }}
              onPress={() => setThick(i + 1)}
              style={[
                styles.tool,
                {
                  borderColor: thick === i + 1 ? colors.primary : colors.border,
                  backgroundColor: colors.surface,
                },
              ]}
            >
              <View
                style={{
                  width: w + 4,
                  height: w + 4,
                  borderRadius: w,
                  backgroundColor: colors.text,
                }}
              />
            </Pressable>
          ))}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('games.draw.undo')}
            onPress={() => play({ game: 'DRAW_AND_GUESS', undo: true })}
            style={[styles.tool, { borderColor: colors.border, backgroundColor: colors.surface }]}
          >
            <Ionicons name="arrow-undo" size={20} color={colors.text} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('games.draw.clear')}
            onPress={() => play({ game: 'DRAW_AND_GUESS', clear: true })}
            style={[styles.tool, { borderColor: colors.border, backgroundColor: colors.surface }]}
          >
            <Ionicons name="trash-outline" size={20} color={colors.danger} />
          </Pressable>
        </View>
      ) : null}

      {view.phase === 'draw' && !drawing ? (
        <TextField
          label={t('games.draw.guess')}
          hideLabel
          placeholder={t('games.draw.guess')}
          value={guess}
          onChangeText={setGuess}
          onSubmitEditing={sendGuess}
          submitBehavior="submit"
          returnKeyType="send"
          autoCorrect={false}
          maxLength={40}
        />
      ) : null}
      {view.guesses.length > 0 ? (
        <View style={styles.guesses}>
          {view.guesses.slice(-6).map((g, i) => (
            <View
              key={`${i}${g}`}
              style={[
                styles.guess,
                { backgroundColor: colors.surfaceMuted, borderRadius: radius.pill },
              ]}
            >
              <AppText variant="caption">{g}</AppText>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const blanks = (lengths: number[]) => lengths.map((n) => '_ '.repeat(n).trim()).join('   ');

function Canvas({
  size,
  strokes,
  brush,
  onStroke,
}: {
  size: number;
  strokes: Stroke[];
  brush: { colour: number; width: number } | null;
  onStroke: (stroke: Stroke) => void;
}) {
  const [line, setLine] = useState<{ x: number; y: number }[]>([]);
  /** Drawn here but not yet in the server's answer, so that a line never blinks away. */
  const [sent, setSent] = useState<{ after: number; strokes: Stroke[] }>({ after: 0, strokes: [] });
  const known = strokes.length;
  const pending = sent.strokes.slice(Math.max(0, known - sent.after));

  const pan = Gesture.Pan()
    .enabled(brush !== null)
    .minDistance(0)
    .runOnJS(true)
    .onBegin(({ x, y }) => setLine([{ x, y }]))
    .onUpdate(({ x, y }) => {
      const last = line.at(-1);
      // Points closer than this add weight, not shape.
      if (!last || Math.hypot(last.x - x, last.y - y) > size / 90) setLine([...line, { x, y }]);
    })
    .onFinalize(() => {
      if (!brush || line.length === 0) return;
      const made = encodeStroke(line, size).map((points) => ({ ...brush, points }));
      setSent({ after: known, strokes: [...pending, ...made] });
      setLine([]);
      made.forEach(onStroke);
    });

  const now = brush && line.length > 0 ? encodeStroke(line, size) : [];
  return (
    <GestureDetector gesture={pan}>
      <View style={[styles.canvas, { width: size, height: size }]}>
        <Svg width={size} height={size} viewBox="0 0 255 255">
          {[...strokes, ...pending, ...now.map((points) => ({ ...brush!, points }))].map((s, i) => (
            <Path
              key={i}
              d={strokePath(s.points)}
              stroke={COLOURS[s.colour]}
              strokeWidth={WIDTHS[s.width - 1]}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          ))}
        </Svg>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  block: { gap: 12 },
  top: { flexDirection: 'row', justifyContent: 'space-between' },
  choices: { gap: 10 },
  canvas: {
    alignSelf: 'center',
    direction: 'ltr',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#D8D2E4',
    overflow: 'hidden',
  },
  tools: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  colour: { width: 34, height: 34, borderRadius: 17, borderWidth: 3 },
  tool: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  guesses: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  guess: { paddingHorizontal: 12, paddingVertical: 4 },
});
