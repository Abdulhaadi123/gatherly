import Ionicons from '@expo/vector-icons/Ionicons';
import { type ReactNode } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { useTheme } from '@/theme/theme';

interface RoundButtonProps {
  icon: keyof typeof Ionicons.glyphMap;
  /** What it does, for screen readers. */
  label: string;
  onPress: () => void;
  /** A thin line around it, on white ground. */
  bordered?: boolean;
  tint?: string;
  /** Something small on top of it: a dot or a count. */
  children?: ReactNode;
}

/** The white circles in a header: search, tickets, notifications, filters. */
export function RoundButton({
  icon,
  label,
  onPress,
  bordered = false,
  tint,
  children,
}: RoundButtonProps) {
  const { colors, layout } = useTheme();
  const size = layout.minTouchTarget;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[
        styles.round,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: colors.surface },
        bordered ? { borderWidth: 1, borderColor: colors.border } : null,
      ]}
    >
      <Ionicons name={icon} size={22} color={tint ?? colors.text} />
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  round: { alignItems: 'center', justifyContent: 'center' },
});
