import { useEffect, useRef } from 'react';
import {
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  View,
} from 'react-native';
import { useTheme } from '@/theme/theme';
import { AppText } from './AppText';

const ROW = 44;
/** Rows above and below the chosen one. */
const AROUND = 2;

interface WheelProps {
  /** What a screen reader calls this column. */
  label: string;
  options: { id: string; label: string }[];
  value: string;
  onChange: (id: string) => void;
}

/** A column that turns: the row that stops in the middle is the choice. Tapping a row works too. */
export function Wheel({ label, options, value, onChange }: WheelProps) {
  const { colors, radius } = useTheme();
  const list = useRef<ScrollViewInstance>(null);
  const index = Math.max(
    options.findIndex((o) => o.id === value),
    0,
  );
  // Where the column rests, so that a choice made by turning it is not scrolled to once more.
  const resting = useRef(index);

  useEffect(() => {
    if (resting.current === index) return;
    resting.current = index;
    list.current?.scrollTo({ y: index * ROW, animated: true });
  }, [index]);

  function settle(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const at = Math.round(event.nativeEvent.contentOffset.y / ROW);
    const picked = options[Math.min(Math.max(at, 0), options.length - 1)];
    if (!picked) return;
    resting.current = options.indexOf(picked);
    if (picked.id !== value) onChange(picked.id);
  }

  return (
    <View style={styles.wheel} accessibilityLabel={label}>
      <View
        style={[styles.middle, { backgroundColor: colors.primarySoft, borderRadius: radius.sm }]}
      />
      <ScrollView
        ref={list}
        // A sheet scrolls too; without this it would take the gesture on Android.
        nestedScrollEnabled
        showsVerticalScrollIndicator={false}
        snapToInterval={ROW}
        decelerationRate="fast"
        contentOffset={{ x: 0, y: index * ROW }}
        contentContainerStyle={styles.rows}
        onMomentumScrollEnd={settle}
        onScrollEndDrag={(event) => {
          // Let go without a flick: there is no momentum to wait for.
          if (!event.nativeEvent.velocity?.y) settle(event);
        }}
      >
        {options.map((option) => {
          const on = option.id === value;
          return (
            <Pressable
              key={option.id}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => onChange(option.id)}
              style={styles.row}
            >
              <AppText
                variant={on ? 'heading' : 'body'}
                color={on ? 'primary' : 'textSecondary'}
                align="center"
                numberOfLines={1}
              >
                {option.label}
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wheel: { flex: 1, height: ROW * (AROUND * 2 + 1) },
  middle: { position: 'absolute', top: ROW * AROUND, start: 0, end: 0, height: ROW },
  rows: { paddingVertical: ROW * AROUND },
  row: { height: ROW, alignItems: 'center', justifyContent: 'center' },
});
