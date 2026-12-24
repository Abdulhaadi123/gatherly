import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Circle, Line, Rect } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { useTheme } from '@/theme/theme';
import type { Aim } from '../replay';
import type { BoardProps } from './props';
import { SlideTable } from './SlideTable';

const CUE = 0;
const EIGHT = 8;
const COLOURS = ['#FFFFFF', '#F2B705', '#1D4ED8', '#D92D20', '#6D28D9', '#EA6A0A', '#15803D', '#7F1D1D', '#16141C']; // prettier-ignore

interface Plan {
  shot: number;
  aim: Aim | null;
  /** Where I put the white ball, when it is in hand. */
  cue: { x: number; y: number } | null;
}

export function Pool({ view, seat, myTurn, width, height, play }: BoardProps<'EIGHT_BALL_POOL'>) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [plan, setPlan] = useState<Plan>({ shot: 0, aim: null, cue: null });
  // What was planned for one shot means nothing for the next.
  const { aim, cue } = plan.shot === view.shots ? plan : { aim: null, cue: null };
  const change = (next: Partial<Plan>) => setPlan({ shot: view.shots, aim, cue, ...next });
  const table = { width: view.width, height: view.height, radius: view.radius };
  const wide = Math.min(width, (height * view.width) / view.height);
  const balls = view.balls.map((b) => (b.id === CUE && cue ? { ...b, ...cue } : b));
  const white = balls.find((b) => b.id === CUE)!;
  const lowest = view.headLine ?? 0;

  function moveCue({ x, y }: { x: number; y: number }) {
    const edge = view.radius + 0.05;
    const at = {
      x: Math.min(view.width - edge, Math.max(edge, x)),
      y: Math.min(view.height - edge, Math.max(Math.max(edge, lowest), y)),
    };
    // Never on top of another ball.
    if (
      view.balls.every(
        (b) => b.id === CUE || Math.hypot(b.x - at.x, b.y - at.y) > view.radius * 2 + 0.05,
      )
    )
      change({ cue: at });
  }

  const mine = view.groups?.[seat] ?? null;
  const foul = view.last?.foul;
  return (
    <View style={styles.block}>
      <SlideTable
        table={table}
        width={wide}
        bodies={balls}
        last={
          view.last ? { key: view.shots, before: view.last.before, replay: view.last.replay } : null
        }
        ground={
          <>
            <Rect width={view.width} height={view.height} fill="#1F7A52" />
            {view.headLine === null ? null : (
              <Line
                x1={0}
                x2={view.width}
                y1={view.headLine}
                y2={view.headLine}
                stroke="rgba(255, 255, 255, 0.4)"
                strokeWidth={0.3}
              />
            )}
            {[0, view.width].flatMap((x) =>
              [0, view.height / 2, view.height].map((y) => (
                <Circle key={`${x}-${y}`} cx={x} cy={y} r={3} fill="#0B2E20" />
              )),
            )}
          </>
        }
        look={(id, size) => <Ball id={id} size={size} />}
        aims={aim && myTurn ? { [CUE]: aim } : {}}
        control={
          myTurn
            ? {
                // The white ball can be picked up when it is in hand; anywhere else is for aiming.
                grab: ({ x, y }) => ({
                  id: CUE,
                  move: view.inHand && Math.hypot(x - white.x, y - white.y) < 5,
                }),
                onAim: (_id, next) => change({ aim: next }),
                onMove: (_id, at) => moveCue(at),
              }
            : null
        }
      />
      <AppText variant="caption" color={foul ? 'danger' : 'textSecondary'} align="center">
        {foul
          ? t(`games.pool.foul.${foul as 'cue_potted' | 'nothing_hit' | 'wrong_ball'}`)
          : mine
            ? t(`games.pool.${mine}`)
            : t('games.pool.open')}
      </AppText>
      {myTurn ? (
        <>
          <AppText variant="caption" color="textSecondary" align="center">
            {t(view.inHand ? 'games.pool.place' : 'games.board.aim')}
          </AppText>
          <Button
            label={
              aim
                ? t('games.board.shoot', { power: Math.round(aim.power * 100) })
                : t('games.board.pull')
            }
            disabled={!aim}
            onPress={() =>
              aim &&
              play({ game: 'EIGHT_BALL_POOL', ...aim, ...(cue && view.inHand ? { cue } : {}) })
            }
          />
        </>
      ) : (
        <View style={{ height: 4, backgroundColor: colors.background }} />
      )}
    </View>
  );
}

function Ball({ id, size }: { id: number; size: number }) {
  const striped = id > EIGHT;
  const colour = COLOURS[striped ? id - EIGHT : id]!;
  return (
    <View
      style={[
        styles.ball,
        {
          width: size,
          height: size,
          borderRadius: size,
          backgroundColor: striped ? '#FFFFFF' : colour,
        },
      ]}
    >
      {striped ? <View style={[styles.stripe, { backgroundColor: colour }]} /> : null}
      {id === CUE ? null : (
        <View
          style={[styles.spot, { width: size * 0.56, height: size * 0.56, borderRadius: size }]}
        >
          <AppText
            style={[styles.number, { fontSize: size * 0.36, lineHeight: size * 0.5 }]}
            allowFontScaling={false}
          >
            {id}
          </AppText>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 10 },
  ball: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  stripe: { position: 'absolute', left: 0, right: 0, top: '22%', bottom: '22%' },
  spot: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF' },
  number: { color: '#16141C', fontWeight: '700' },
});
