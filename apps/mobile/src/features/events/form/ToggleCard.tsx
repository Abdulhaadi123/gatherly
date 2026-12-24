import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/theme/theme';

interface ToggleCardProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  title: string;
  body: string;
  /** Drawn instead of a tick box. */
  icon?: keyof typeof Ionicons.glyphMap;
  /** Orange while it is off, for a choice worth a second look. */
  warnWhenOff?: boolean;
}

/** A whole card that is one switch: its title, what it means, and whether it is on. */
export function ToggleCard({
  checked,
  onChange,
  title,
  body,
  icon,
  warnWhenOff = false,
}: ToggleCardProps) {
  const { colors, radius } = useTheme();
  const warn = warnWhenOff && !checked;
  const accent = warn ? colors.warning : colors.primary;

  return (
    <Pressable
      accessibilityRole={icon ? 'switch' : 'checkbox'}
      accessibilityLabel={title}
      accessibilityHint={body}
      accessibilityState={{ checked }}
      onPress={() => onChange(!checked)}
      style={[
        styles.card,
        {
          borderRadius: radius.lg,
          borderColor: accent,
          backgroundColor: warn ? colors.warningSoft : colors.primarySoft,
        },
      ]}
    >
      {icon ? (
        <Ionicons name={icon} size={22} color={accent} />
      ) : (
        <Ionicons name={checked ? 'checkbox' : 'square-outline'} size={26} color={accent} />
      )}
      <View style={styles.text}>
        <AppText variant="bodyStrong">{title}</AppText>
        <AppText variant="caption" color="textSecondary">
          {body}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderWidth: 1 },
  text: { flex: 1, gap: 4 },
});
