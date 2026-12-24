import Ionicons from '@expo/vector-icons/Ionicons';
import { type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/theme';

interface CheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** What a screen reader says. The visible text goes in `children`. */
  accessibilityLabel: string;
  /** Draws the box in the error colour (e.g. "you must accept to continue"). */
  invalid?: boolean;
  /** A square box beside the first line, for long texts. */
  top?: boolean;
  /** Without a frame, as part of a page that already has its own. */
  bare?: boolean;
  children: ReactNode;
}

/** A tick box with a label next to it. The whole row is the tap target. */
export function Checkbox({
  checked,
  onChange,
  accessibilityLabel,
  invalid = false,
  top = false,
  bare = false,
  children,
}: CheckboxProps) {
  const { colors, radius, layout } = useTheme();

  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked }}
      onPress={() => onChange(!checked)}
      style={[
        styles.row,
        top && styles.top,
        {
          minHeight: layout.minTouchTarget,
          borderRadius: radius.md,
          borderColor: invalid ? colors.danger : colors.border,
          backgroundColor: colors.surface,
        },
        bare && styles.bare,
      ]}
    >
      <View
        style={[
          styles.box,
          top && styles.square,
          {
            borderColor: checked ? colors.primary : invalid ? colors.danger : colors.border,
            backgroundColor: checked ? colors.primary : 'transparent',
          },
        ]}
      >
        {checked ? <Ionicons name="checkmark" size={18} color={colors.textOnPrimary} /> : null}
      </View>
      <View style={styles.label}>{children}</View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  top: { alignItems: 'flex-start' },
  bare: { borderWidth: 0, paddingHorizontal: 0, backgroundColor: 'transparent' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderWidth: 1 },
  box: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  square: { borderRadius: 8 },
  label: { flex: 1 },
});
