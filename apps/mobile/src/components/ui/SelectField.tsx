import Ionicons from '@expo/vector-icons/Ionicons';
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
  /** Small capitals for the label, as on long forms. */
  caps?: boolean;
  /** A short note at the far end of the label row. */
  aside?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  /** The label inside the box, over the value. */
  inset?: boolean;
}

/** A box that looks like an input but opens a list (city, birth day...). */
export function SelectField({
  label,
  value,
  placeholder,
  onPress,
  error,
  disabled = false,
  caps = false,
  aside,
  icon,
  inset = false,
}: SelectFieldProps) {
  const { colors, radius, layout } = useTheme();

  return (
    <View style={styles.wrap}>
      {label && !inset ? (
        <View style={styles.labelRow}>
          <AppText
            variant={caps ? 'label' : 'bodyStrong'}
            color={caps ? 'textSecondary' : 'text'}
            style={styles.value}
          >
            {label}
          </AppText>
          {aside ? (
            <AppText variant="caption" color="textSecondary">
              {aside}
            </AppText>
          ) : null}
        </View>
      ) : null}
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
            backgroundColor: disabled && !inset ? colors.surfaceMuted : colors.surface,
          },
        ]}
      >
        {icon ? <Ionicons name={icon} size={20} color={colors.primary} /> : null}
        <View style={[styles.value, inset && styles.inset]}>
          {inset ? (
            <AppText variant="caption" color="textSecondary">
              {label}
            </AppText>
          ) : null}
          <AppText
            variant={inset && !value ? 'bodyStrong' : 'body'}
            color={value ? 'text' : 'textSecondary'}
          >
            {value ?? placeholder}
          </AppText>
        </View>
        {disabled ? null : <Ionicons name="chevron-down" size={20} color={colors.textSecondary} />}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6, flex: 1 },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    borderWidth: 1,
  },
  value: { flex: 1 },
  inset: { paddingVertical: 7 },
});
