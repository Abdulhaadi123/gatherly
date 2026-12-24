import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet } from 'react-native';
import { useTheme } from '@/theme/theme';

interface HeaderButtonProps {
  icon: keyof typeof Ionicons.glyphMap;
  /** What it does, for screen readers. */
  label: string;
  onPress: () => void;
}

/** The sand-coloured circles in a white bar: back and more. */
export function HeaderButton({ icon, label, onPress }: HeaderButtonProps) {
  const { colors, layout } = useTheme();
  const size = layout.minTouchTarget;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[
        styles.round,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: colors.surfaceMuted },
      ]}
    >
      <Ionicons name={icon} size={22} color={colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  round: { alignItems: 'center', justifyContent: 'center' },
});
