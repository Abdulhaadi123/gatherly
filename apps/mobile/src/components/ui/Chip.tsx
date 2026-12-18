import { Pressable, StyleSheet } from 'react-native';
import { useTheme } from '@/theme/theme';
import { AppText } from './AppText';

interface ChipProps {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  /** Quiet look for sorts: a tint when chosen, plain text otherwise. */
  soft?: boolean;
}

/** Filter pill (All / Community / Event ...). Selected = solid primary. */
export function Chip({ label, selected = false, soft = false, onPress }: ChipProps) {
  const fill = soft ? (selected ? 'primarySoft' : null) : selected ? 'primary' : 'surface';
  const { colors, radius, layout } = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[
        styles.base,
        {
          minHeight: layout.minTouchTarget,
          borderRadius: radius.pill,
          backgroundColor: fill ? colors[fill] : 'transparent',
          borderColor: soft ? 'transparent' : selected ? colors.primary : colors.border,
        },
      ]}
    >
      <AppText
        variant="bodyStrong"
        color={selected ? (soft ? 'primary' : 'textOnPrimary') : 'text'}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    borderWidth: 1,
  },
});
