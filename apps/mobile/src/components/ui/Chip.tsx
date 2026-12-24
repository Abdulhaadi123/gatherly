import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet } from 'react-native';
import { useTheme } from '@/theme/theme';
import { AppText } from './AppText';

const SOFT_HEIGHT = 34;
const LOW_HEIGHT = 37;

interface ChipProps {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  /** Small and quiet, for sorts: a tint when chosen, plain text otherwise. */
  soft?: boolean;
  /** Less padding, for a fixed set that should stay on one line. */
  dense?: boolean;
  /** A lower pill: a dozen of them that should fit on one page. */
  low?: boolean;
  /** Rounded corners instead of a full pill, and lighter words: many of them side by side. */
  boxy?: boolean;
  /** `boxy`, with a tint and a line around it when chosen: a row of categories. */
  tile?: boolean;
  /** Drawn before the label. */
  icon?: keyof typeof Ionicons.glyphMap;
}

/** Filter pill (All / Community / Event ...). Selected = solid primary. */
export function Chip({
  label,
  selected = false,
  soft = false,
  dense = false,
  low = false,
  boxy: rounded = false,
  tile = false,
  icon,
  onPress,
}: ChipProps) {
  const boxy = rounded || tile;
  const tinted = soft || tile;
  const fill = selected ? (tinted ? 'primarySoft' : 'primary') : soft ? null : 'surface';
  const ink = selected ? (tinted ? 'primary' : 'textOnPrimary') : 'text';
  const { colors, radius, layout } = useTheme();
  const height = soft ? SOFT_HEIGHT : low ? LOW_HEIGHT : layout.minTouchTarget;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      // Drawn small, touched like any other button.
      hitSlop={(layout.minTouchTarget - height) / 2}
      style={[
        styles.base,
        (dense || soft || boxy) && styles.dense,
        {
          minHeight: height,
          borderRadius: boxy ? radius.md : radius.pill,
          backgroundColor: fill ? colors[fill] : 'transparent',
          borderColor: soft ? 'transparent' : selected ? colors.primary : colors.border,
        },
      ]}
    >
      {icon ? <Ionicons name={icon} size={16} color={colors[ink]} /> : null}
      <AppText
        variant={boxy ? 'body' : 'bodyStrong'}
        color={ink}
        style={soft ? styles.softText : low ? styles.lowText : undefined}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    borderWidth: 1,
  },
  dense: { paddingHorizontal: 11 },
  lowText: { fontSize: 14, lineHeight: 19 },
  softText: { fontSize: 14 },
});
