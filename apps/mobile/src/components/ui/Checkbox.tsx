import { Ionicons } from '@expo/vector-icons';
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
  children: ReactNode;
}

/** A tick box with a label next to it. The whole row is the tap target. */
export function Checkbox({
  checked,
  onChange,
  accessibilityLabel,
  invalid = false,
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
        {
          minHeight: layout.minTouchTarget,
          borderRadius: radius.md,
          borderColor: invalid ? colors.danger : colors.border,
          backgroundColor: colors.surface,
        },
      ]}
    >
      <View
        style={[
          styles.box,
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
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderWidth: 1 },
  box: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { flex: 1 },
});
