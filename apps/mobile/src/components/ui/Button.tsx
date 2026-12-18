import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';
import { useTheme } from '@/theme/theme';
import { AppText } from './AppText';

interface ButtonProps {
  label: string;
  onPress: () => void;
  /** `tonal` = soft purple with purple text, for actions inside a card. */
  variant?: 'primary' | 'secondary' | 'tonal';
  loading?: boolean;
  disabled?: boolean;
  /** Smaller pill for toolbars and headers (one line, content-sized). */
  compact?: boolean;
  accessibilityHint?: string;
  /** Drawn before the label. */
  icon?: keyof typeof Ionicons.glyphMap;
}

/** Full-pill call-to-action. Height 52 keeps it well above the 44pt touch minimum. */
export function Button({
  label,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  compact = false,
  accessibilityHint,
  icon,
}: ButtonProps) {
  const { colors, radius, layout } = useTheme();
  const primary = variant === 'primary';
  const tonal = variant === 'tonal';
  const inactive = disabled || loading;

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
        compact && styles.compact,
        {
          minHeight: compact ? layout.minTouchTarget : Math.max(52, layout.minTouchTarget),
          borderRadius: radius.pill,
          backgroundColor: primary
            ? pressed
              ? colors.primaryPressed
              : colors.primary
            : tonal
              ? colors.primarySoft
              : colors.surface,
          borderColor: primary ? colors.primary : tonal ? colors.primarySoft : colors.border,
          opacity: inactive ? 0.6 : 1,
        },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={primary ? colors.textOnPrimary : colors.primary} />
      ) : (
        <>
          {icon ? (
            <Ionicons
              name={icon}
              size={18}
              color={primary ? colors.textOnPrimary : tonal ? colors.primary : colors.text}
            />
          ) : null}
          <AppText
            variant="button"
            color={primary ? 'textOnPrimary' : tonal ? 'primary' : 'text'}
            numberOfLines={compact ? 1 : undefined}
          >
            {label}
          </AppText>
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
