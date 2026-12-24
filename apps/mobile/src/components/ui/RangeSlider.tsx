import { useRef, useState } from 'react';
import { type GestureResponderEvent, I18nManager, StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/theme';

type End = 'min' | 'max';

interface RangeSliderProps {
  lower: number;
  upper: number;
  value: { min: number; max: number };
  /** One end was moved to `to`; the caller rounds and keeps the ends in order. */
  onChange: (end: End, to: number) => void;
  /** What a screen reader calls each end. */
  label: (end: End) => string;
}

const THUMB = 28;

/** Two thumbs on one track, for a range such as ages. Mirrors in right-to-left languages. */
export function RangeSlider({ lower, upper, value, onChange, label }: RangeSliderProps) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const start = useRef({ x: 0, value: 0 });
  const span = upper - lower;
  const at = (v: number) => ((v - lower) / span) * width;
  const side = I18nManager.isRTL ? -1 : 1;

  const grab = (end: End) => (e: GestureResponderEvent) => {
    start.current = { x: e.nativeEvent.pageX, value: value[end] };
  };
  const drag = (end: End) => (e: GestureResponderEvent) => {
    if (width === 0) return;
    const moved = ((e.nativeEvent.pageX - start.current.x) * side * span) / width;
    onChange(end, start.current.value + moved);
  };

  return (
    <View style={styles.box}>
      <View
        style={[styles.track, { backgroundColor: colors.border }]}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      >
        <View
          style={[
            styles.filled,
            {
              start: at(value.min),
              width: at(value.max) - at(value.min),
              backgroundColor: colors.primary,
            },
          ]}
        />
        {(['min', 'max'] as const).map((end) => (
          <View
            key={end}
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel={label(end)}
            accessibilityValue={{ min: lower, max: upper, now: value[end] }}
            accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
            onAccessibilityAction={(e) =>
              onChange(end, value[end] + (e.nativeEvent.actionName === 'increment' ? 1 : -1))
            }
            onStartShouldSetResponder={() => true}
            onResponderTerminationRequest={() => false}
            onResponderGrant={grab(end)}
            onResponderMove={drag(end)}
            hitSlop={12}
            style={[
              styles.thumb,
              {
                start: at(value[end]) - THUMB / 2,
                backgroundColor: colors.surface,
                borderColor: colors.primary,
              },
            ]}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { height: THUMB + 12, justifyContent: 'center', paddingHorizontal: THUMB / 2 },
  track: { height: 6, borderRadius: 3 },
  filled: { position: 'absolute', top: 0, bottom: 0 },
  thumb: {
    position: 'absolute',
    top: -(THUMB - 6) / 2,
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    borderWidth: 4,
  },
});
