import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/theme/theme';
import { seatColour } from '../catalog';
import type { BoardProps } from './props';

const EDGE = 14;
/** Wider than the line itself, so that a finger finds it. */
const REACH = 30;
const THICK = 6;

export function DotsAndBoxes({ view, myTurn, width, play }: BoardProps<'DOTS_AND_BOXES'>) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const { side } = view;
  const size = Math.min(width, 420);
  const gap = (size - EDGE * 2) / side;
  const across = (side + 1) * side;

  return (
    <View
      style={[
        styles.board,
        { width: size, height: size, backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      {view.boxes.map((owner, box) =>
        owner === -1 ? null : (
          <View
            key={`b${box}`}
            style={{
              position: 'absolute',
              left: EDGE + (box % side) * gap,
              top: EDGE + Math.floor(box / side) * gap,
              width: gap,
              height: gap,
              backgroundColor: seatColour(owner),
              opacity: 0.32,
            }}
          />
        ),
      )}
      {view.lines.map((owner, line) => {
        const flat = line < across;
        const n = flat ? line : line - across;
        const row = Math.floor(n / (flat ? side : side + 1));
        const column = n % (flat ? side : side + 1);
        const left = EDGE + column * gap;
        const top = EDGE + row * gap;
        const drawn = owner !== -1;
        return (
          <Pressable
            key={line}
            accessibilityRole="button"
            accessibilityLabel={t('games.board.line', { n: line + 1 })}
            disabled={!myTurn || drawn}
            onPress={() => play({ game: 'DOTS_AND_BOXES', line })}
            style={[
              styles.reach,
              flat
                ? { left: left + 6, top: top - REACH / 2, width: gap - 12, height: REACH }
                : { left: left - REACH / 2, top: top + 6, width: REACH, height: gap - 12 },
            ]}
          >
            <View
              style={[
                flat ? { width: gap, height: THICK } : { width: THICK, height: gap },
                styles.line,
                {
                  backgroundColor: drawn ? seatColour(owner) : colors.border,
                  opacity: drawn && line !== view.last ? 0.75 : 1,
                },
              ]}
            />
          </Pressable>
        );
      })}
      {Array.from({ length: (side + 1) ** 2 }, (_, dot) => (
        <View
          key={`d${dot}`}
          pointerEvents="none"
          style={[
            styles.dot,
            {
              left: EDGE + (dot % (side + 1)) * gap - 6,
              top: EDGE + Math.floor(dot / (side + 1)) * gap - 6,
              backgroundColor: colors.text,
            },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  board: { alignSelf: 'center', direction: 'ltr', borderRadius: 20, borderWidth: 1 },
  reach: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  line: { borderRadius: 3 },
  dot: { position: 'absolute', width: 12, height: 12, borderRadius: 6 },
});
