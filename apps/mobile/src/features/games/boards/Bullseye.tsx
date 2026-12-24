import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Circle, Line, Rect } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { seatColour } from '../catalog';
import type { Aim } from '../replay';
import type { BoardProps } from './props';
import { SlideTable } from './SlideTable';

const RING_COLOURS = ['#B42318', '#FFFFFF', '#2F5FD0', '#FFFFFF'];

export function Bullseye({ view, seat, myTurn, width, height, play }: BoardProps<'BULLSEYE'>) {
  const { t } = useTranslation();
  const [x, setX] = useState(view.width / 2);
  const [plan, setPlan] = useState<{ throw: number; aim: Aim | null }>({ throw: 0, aim: null });
  // An aim is for one throw only.
  const aim = plan.throw === view.throws ? plan.aim : null;
  const wide = Math.min(width, (height * view.width) / view.height);
  const mine = { id: view.next, x, y: view.line };

  return (
    <View style={styles.block}>
      <SlideTable
        table={{ width: view.width, height: view.height, radius: view.radius }}
        width={wide}
        bodies={myTurn ? [...view.pucks, mine] : view.pucks}
        last={
          view.last
            ? { key: view.throws, before: view.last.before, replay: view.last.replay }
            : null
        }
        ground={
          <>
            <Rect width={view.width} height={view.height} fill="#DCE9F5" />
            {[...view.rings].reverse().map((ring, i) => (
              <Circle
                key={ring.points}
                cx={view.target.x}
                cy={view.target.y}
                r={ring.radius}
                fill={RING_COLOURS[view.rings.length - 1 - i]}
                stroke="#8FA8C2"
                strokeWidth={0.3}
              />
            ))}
            <Line
              x1={0}
              x2={view.width}
              y1={view.line}
              y2={view.line}
              stroke="#8FA8C2"
              strokeWidth={0.5}
            />
          </>
        }
        look={(id, size) => <Puck id={id} size={size} />}
        aims={aim && myTurn ? { [view.next]: aim } : {}}
        control={
          myTurn
            ? {
                // On the line the puck slides from side to side; a pull from anywhere else aims it.
                grab: (at) => ({ id: view.next, move: Math.abs(at.y - view.line) < 6 }),
                onAim: (_id, next) =>
                  setPlan({ throw: view.throws, aim: next && next.dy < -0.1 ? next : null }),
                onMove: (_id, at) =>
                  setX(Math.min(view.width - view.radius, Math.max(view.radius, at.x))),
              }
            : null
        }
      />
      <AppText variant="caption" color="textSecondary" align="center">
        {t('games.bullseye.left', { mine: view.left[seat], theirs: view.left[1 - seat] })}
      </AppText>
      {myTurn ? (
        <>
          <AppText variant="caption" color="textSecondary" align="center">
            {t('games.bullseye.hint')}
          </AppText>
          <Button
            label={
              aim
                ? t('games.board.shoot', { power: Math.round(aim.power * 100) })
                : t('games.board.pull')
            }
            disabled={!aim}
            onPress={() => aim && play({ game: 'BULLSEYE', x, ...aim })}
          />
        </>
      ) : null}
    </View>
  );
}

/** Even numbers belong to the first player, odd ones to the second. */
export function Puck({ id, size }: { id: number; size: number }) {
  return (
    <View
      style={[
        styles.puck,
        { width: size, height: size, borderRadius: size, backgroundColor: seatColour(id % 2) },
      ]}
    >
      <View style={[styles.cap, { borderRadius: size }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 10 },
  puck: { padding: 4, borderWidth: 1, borderColor: 'rgba(0, 0, 0, 0.35)' },
  cap: { flex: 1, borderWidth: 2, borderColor: 'rgba(255, 255, 255, 0.55)' },
});
