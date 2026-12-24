import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Circle, Rect } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { firstName, rivalOf } from '../logic';
import type { Aim } from '../replay';
import { Puck } from './Bullseye';
import type { BoardProps } from './props';
import { SlideTable } from './SlideTable';

/** Both plan in secret, then everything moves at once. */
export function Knockout({
  game,
  view,
  seat,
  myTurn,
  width,
  height,
  play,
}: BoardProps<'KNOCKOUT'>) {
  const { t } = useTranslation();
  const [plan, setPlan] = useState<{ round: number; aims: Record<number, Aim> }>({
    round: 0,
    aims: {},
  });
  // A plan is for one round only.
  const aims = plan.round === view.round ? plan.aims : {};
  const wide = Math.min(width, height, 420);
  const mine = view.pucks.filter((p) => p.id % 2 === seat);

  function setAim(id: number, aim: Aim | null) {
    const { [id]: _old, ...others } = aims;
    setPlan({ round: view.round, aims: aim ? { ...others, [id]: aim } : others });
  }

  return (
    <View style={styles.block}>
      <AppText variant="caption" color="textSecondary" align="center">
        {t('games.board.round', { n: Math.min(view.round, view.rounds), of: view.rounds })}
      </AppText>
      <SlideTable
        table={{ width: view.size, height: view.size, radius: view.radius }}
        width={wide}
        bodies={view.pucks}
        last={
          view.last
            ? { key: view.last.round, before: view.last.before, replay: view.last.replay }
            : null
        }
        ground={
          <>
            <Rect width={view.size} height={view.size} fill="#1B1830" />
            <Circle
              cx={view.size / 2}
              cy={view.size / 2}
              r={view.floor}
              fill="#5B4B8A"
              stroke="#B5A3FF"
              strokeWidth={0.8}
            />
          </>
        }
        look={(id, size) => <Puck id={id} size={size} />}
        aims={myTurn ? aims : {}}
        control={
          myTurn
            ? {
                grab: (at) => {
                  const near = mine
                    .map((p) => ({ id: p.id, far: Math.hypot(p.x - at.x, p.y - at.y) }))
                    .sort((a, b) => a.far - b.far)[0];
                  return near && near.far < 14 ? { id: near.id, move: false } : null;
                },
                onAim: setAim,
              }
            : null
        }
      />
      {game.status === 'ACTIVE' ? (
        <AppText variant="caption" color="textSecondary" align="center">
          {t(myTurn ? 'games.knockout.hint' : 'games.knockout.waiting', {
            name: firstName(rivalOf(game)?.user.displayName ?? ''),
          })}
        </AppText>
      ) : null}
      {myTurn ? (
        <Button
          label={t('games.knockout.ready', { count: Object.keys(aims).length, of: mine.length })}
          onPress={() =>
            play({
              game: 'KNOCKOUT',
              flicks: Object.entries(aims).map(([puck, aim]) => ({ puck: Number(puck), ...aim })),
            })
          }
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ block: { gap: 10 } });
