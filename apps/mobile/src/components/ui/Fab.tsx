import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet } from 'react-native';
import { useTheme } from '@/theme/theme';

interface FabProps {
  /** What it does, for screen readers. */
  label: string;
  /** How far it floats above the bottom edge. */
  bottom: number;
  onPress: () => void;
}

/** The round "+" that floats in the corner of a page where something can be made. */
export function Fab({ label, bottom, onPress }: FabProps) {
  const { colors, shadow } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[
        styles.fab,
        shadow.floating,
        {
          bottom,
          backgroundColor: colors.primary,
          experimental_backgroundImage: `linear-gradient(135deg, ${colors.primaryLight}, ${colors.primary})`,
        },
      ]}
    >
      <Ionicons name="add" size={30} color={colors.textOnPrimary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    end: 20,
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
