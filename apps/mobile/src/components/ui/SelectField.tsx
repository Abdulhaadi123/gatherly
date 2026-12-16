import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/theme';
import { AppText } from './AppText';

interface SelectFieldProps {
  /** Shown above the box. Leave out when several boxes share one label (day / month / year). */
  label?: string;
  value: string | null;
  placeholder: string;
  onPress: () => void;
  /** i18n key of an error message, or null. */
  error?: string | null;
  disabled?: boolean;
}

/** A box that looks like an input but opens a list (city, birth day...). */
export function SelectField({
  label,
  value,
  placeholder,
  onPress,
  error,
  disabled = false,
}: SelectFieldProps) {
  const { colors, radius, layout } = useTheme();

  return (
    <View style={styles.wrap}>
      {label ? <AppText variant="bodyStrong">{label}</AppText> : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label ? `${label}: ${value ?? placeholder}` : (value ?? placeholder)}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onPress}
        style={[
          styles.box,
          {
            minHeight: Math.max(52, layout.minTouchTarget),
            borderRadius: radius.md,
            borderColor: error ? colors.danger : colors.border,
            backgroundColor: disabled ? colors.surfaceMuted : colors.surface,
          },
        ]}
      >
        <AppText variant="body" color={value ? 'text' : 'textSecondary'} style={styles.value}>
          {value ?? placeholder}
        </AppText>
        {disabled ? null : <Ionicons name="chevron-down" size={20} color={colors.textSecondary} />}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6, flex: 1 },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    borderWidth: 1,
  },
  value: { flex: 1 },
});
