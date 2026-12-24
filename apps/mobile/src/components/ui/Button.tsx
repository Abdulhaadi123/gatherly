import Ionicons from '@expo/vector-icons/Ionicons';
import { ActivityIndicator, I18nManager, Pressable, StyleSheet } from 'react-native';
import { useTheme } from '@/theme/theme';
import type { ColorTokens } from '@/theme/tokens';
import { AppText } from './AppText';

type ButtonVariant =
  | 'primary'
  | 'deep'
  | 'secondary'
  | 'plain'
  | 'link'
  | 'tonal'
  | 'outlined'
  | 'muted'
  | 'danger'
  | 'dangerSoft'
  | 'dangerOutlined'
  | 'done';
type Paint = keyof ColorTokens | 'transparent';

/** What each kind is made of; tokens, so that both themes work. */
const LOOKS: Record<ButtonVariant, { ground: Paint; edge: Paint; ink: keyof ColorTokens }> = {
  primary: { ground: 'primary', edge: 'primary', ink: 'textOnPrimary' },
  deep: { ground: 'deep', edge: 'deep', ink: 'textOnPrimary' },
  secondary: { ground: 'surface', edge: 'border', ink: 'text' },
  plain: { ground: 'transparent', edge: 'transparent', ink: 'text' },
  link: { ground: 'transparent', edge: 'transparent', ink: 'primary' },
  tonal: { ground: 'primarySoft', edge: 'primarySoft', ink: 'primary' },
  outlined: { ground: 'primarySoft', edge: 'primaryEdge', ink: 'primary' },
  muted: { ground: 'buttonMuted', edge: 'buttonMuted', ink: 'text' },
  done: { ground: 'successSoft', edge: 'successSoft', ink: 'success' },
  danger: { ground: 'danger', edge: 'danger', ink: 'textOnPrimary' },
  dangerOutlined: { ground: 'surface', edge: 'danger', ink: 'danger' },
  dangerSoft: { ground: 'dangerSoft', edge: 'dangerEdge', ink: 'danger' },
};

interface ButtonProps {
  label: string;
  onPress: () => void;
  /**
   * `plain` = words only, beside a primary one. `link` = the same in purple, for the go-ahead. `tonal` = soft purple with purple text, for actions
   * inside a card. `muted` = a quiet grey pill beside a primary one. `danger` cannot be undone.
   * `done` = green: this already happened.
   * `deep` = dark blue: a second way on, right above a primary one.
   * `outlined` and `dangerSoft` = the go-ahead inside a confirm dialog, the second as a warning.
   */
  variant?: ButtonVariant;
  loading?: boolean;
  disabled?: boolean;
  /** Smaller pill for toolbars and headers (one line, content-sized). */
  compact?: boolean;
  /** Compact with small letters, at the end of a line of text. */
  small?: boolean;
  accessibilityHint?: string;
  /** Drawn before the label. */
  icon?: keyof typeof Ionicons.glyphMap;
  /** An arrow after the label: this opens a flow. */
  forward?: boolean;
  /** Rounded corners instead of a full pill, for the bar under a flow. */
  boxy?: boolean;
  /** Less room at the sides: two long labels share a row. */
  tight?: boolean;
}

/** Full-pill call-to-action. Height 52 keeps it well above the 44pt touch minimum. */
export function Button({
  label,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  small = false,
  compact = small,
  accessibilityHint,
  icon,
  forward = false,
  boxy = false,
  tight = false,
}: ButtonProps) {
  const { colors, radius, layout } = useTheme();
  const look = LOOKS[variant];
  const inactive = disabled || loading;
  const paint = (name: Paint) => (name === 'transparent' ? name : colors[name]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        (compact || tight) && styles.compact,
        {
          minHeight: compact ? layout.minTouchTarget : Math.max(52, layout.minTouchTarget),
          borderRadius: boxy ? radius.md : radius.pill,
          backgroundColor: paint(pressed && variant === 'primary' ? 'primaryPressed' : look.ground),
          borderColor: paint(look.edge),
          opacity: inactive ? 0.6 : 1,
        },
      ]}
    >
      {loading ? (
        <ActivityIndicator
          color={look.ink === 'textOnPrimary' ? colors.textOnPrimary : colors.primary}
        />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={18} color={colors[look.ink]} /> : null}
          <AppText
            variant={small ? 'small' : 'button'}
            color={look.ink}
            numberOfLines={compact ? 1 : undefined}
          >
            {label}
          </AppText>
          {forward ? (
            <Ionicons
              name={I18nManager.isRTL ? 'arrow-back' : 'arrow-forward'}
              size={20}
              color={colors[look.ink]}
            />
          ) : null}
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    borderWidth: 1,
  },
  compact: { paddingHorizontal: 16 },
});
