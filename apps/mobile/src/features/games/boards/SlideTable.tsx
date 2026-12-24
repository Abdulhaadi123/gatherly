import { type ReactNode, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Line } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import {
  type Aim,
  aimFrom,
  placeAt,
  type Replay,
  type Spot,
  type Track,
  tracksOf,
} from '../replay';

interface SlideTableProps {
  /** The table in its own units, and how wide it is drawn. */
  table: { width: number; height: number; radius: number };
  width: number;
  /** Everything as it lies now. */
  bodies: Spot[];
  /** The last shot, shown once when `key` changes. */
  last: { key: number; before: Spot[]; replay: Replay } | null;
  /** Felt, rings, pockets: drawn in table units. */
  ground: ReactNode;
  look: (id: number, size: number) => ReactNode;
  aims: Record<number, Aim>;
  /** Null while it is not my turn. */
  control: {
    /** What a touch at this place does: aim one of my pieces, or move one. */
    grab: (at: { x: number; y: number }) => { id: number; move: boolean } | null;
    onAim: (id: number, aim: Aim | null) => void;
    onMove?: (id: number, at: { x: number; y: number }) => void;
  } | null;
}

/** How far a finger pulls for a full shot, as a part of the table's width. */
const FULL_PULL = 0.6;

/** A table on which round things slide: shows the last shot, then lets the player aim the next. */
export function SlideTable({
  table,
  width,
  bodies,
  last,
  ground,
  look,
  aims,
  control,
}: SlideTableProps) {
  const [shown, setShown] = useState<number | null>(null);
  const scale = width / table.width;
  const playing = last !== null && last.key !== shown;
  const [grabbed, setGrabbed] = useState<{ id: number; move: boolean; x: number; y: number } | null>(null); // prettier-ignore

  const pan = Gesture.Pan()
    .enabled(control !== null && !playing)
    .minDistance(0)
    .runOnJS(true)
    .onBegin(({ x, y }) => {
      const found = control?.grab({ x: x / scale, y: y / scale });
      setGrabbed(found ? { ...found, x, y } : null);
    })
    .onUpdate(({ x, y }) => {
      if (!grabbed || !control) return;
      if (grabbed.move) return control.onMove?.(grabbed.id, { x: x / scale, y: y / scale });
      control.onAim(grabbed.id, aimFrom(x - grabbed.x, y - grabbed.y, width * FULL_PULL));
    })
    .onFinalize(() => setGrabbed(null));

  const still = bodies.map((b): Track => ({ ...b, course: [], gone: null }));
  return (
    <GestureDetector gesture={pan}>
      <View style={[styles.table, { width, height: table.height * scale }]}>
        <Svg
          width={width}
          height={table.height * scale}
          viewBox={`0 0 ${table.width} ${table.height}`}
          style={StyleSheet.absoluteFill}
        >
          {ground}
          {playing
            ? null
            : bodies.map((b) => {
                const aim = aims[b.id];
                if (!aim) return null;
                const end = (length: number) => ({
                  x2: b.x + aim.dx * length,
                  y2: b.y + aim.dy * length,
                });
                return [
                  <Line
                    key={`far${b.id}`}
                    x1={b.x}
                    y1={b.y}
                    {...end(table.height)}
                    stroke="rgba(255, 255, 255, 0.55)"
                    strokeWidth={table.width / 160}
                    strokeDasharray={[table.width / 50, table.width / 50]}
                  />,
                  <Line
                    key={`near${b.id}`}
                    x1={b.x}
                    y1={b.y}
                    {...end(table.radius + aim.power * table.width * 0.4)}
                    stroke="#FFD54A"
                    strokeWidth={table.width / 60}
                    strokeLinecap="round"
                  />,
                ];
              })}
        </Svg>
        {playing ? (
          <Shot
            key={last.key}
            tracks={tracksOf(last.before, last.replay)}
            replay={last.replay}
            scale={scale}
            radius={table.radius}
            look={look}
            onEnd={() => setShown(last.key)}
          />
        ) : (
          still.map((track) => (
            <Body
              key={track.id}
              track={track}
              at={null}
              friction={1}
              scale={scale}
              radius={table.radius}
            >
              {look(track.id, table.radius * 2 * scale)}
            </Body>
          ))
        )}
      </View>
    </GestureDetector>
  );
}

interface ShotProps {
  tracks: Track[];
  replay: Replay;
  scale: number;
  radius: number;
  look: SlideTableProps['look'];
  onEnd: () => void;
}

/** One shot from start to end. Mounted anew for each, so its clock always begins at nought. */
function Shot({ tracks, replay, scale, radius, look, onEnd }: ShotProps) {
  const at = useSharedValue(0);
  const { seconds } = replay;
  useEffect(() => {
    at.value = withTiming(
      seconds,
      { duration: seconds * 1000, easing: Easing.linear },
      (finished) => {
        if (finished) scheduleOnRN(onEnd);
      },
    );
    // The way it ends does not change while it runs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at, seconds]);
  return tracks.map((track) => (
    <Body
      key={track.id}
      track={track}
      at={at}
      friction={replay.friction}
      scale={scale}
      radius={radius}
    >
      {look(track.id, radius * 2 * scale)}
    </Body>
  ));
}

interface BodyProps {
  track: Track;
  at: SharedValue<number> | null;
  friction: number;
  scale: number;
  radius: number;
  children: ReactNode;
}

function Body({ track, at, friction, scale, radius, children }: BodyProps) {
  const style = useAnimatedStyle(() => {
    const { x, y, visible } = placeAt(track, friction, at ? at.value : 0);
    return {
      opacity: visible ? 1 : 0,
      transform: [{ translateX: (x - radius) * scale }, { translateY: (y - radius) * scale }],
    };
  });
  return (
    <Animated.View pointerEvents="none" style={[styles.body, style]}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  table: { alignSelf: 'center', direction: 'ltr', borderRadius: 14, overflow: 'hidden' },
  body: { position: 'absolute', left: 0, top: 0 },
});
