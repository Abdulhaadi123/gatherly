import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';
import { useTheme } from '@/theme/theme';
import { AppText } from './AppText';

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary';
  loading?: boolean;
  disabled?: boolean;
  accessibilityHint?: string;
}

/** Full-pill call-to-action. Height 52 keeps it well above the 44pt touch minimum. */
export function Button({
  label,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  accessibilityHint,
}: ButtonProps) {
  const { colors, radius, layout } = useTheme();
  const primary = variant === 'primary';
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
        {
          minHeight: Math.max(52, layout.minTouchTarget),
          borderRadius: radius.pill,
          backgroundColor: primary
            ? pressed
              ? colors.primaryPressed
              : colors.primary
            : colors.surface,
          borderColor: primary ? colors.primary : colors.border,
          opacity: inactive ? 0.6 : 1,
        },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={primary ? colors.textOnPrimary : colors.primary} />
      ) : (
        <AppText variant="button" color={primary ? 'textOnPrimary' : 'text'}>
          {label}
        </AppText>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    borderWidth: 1,
  },
});
