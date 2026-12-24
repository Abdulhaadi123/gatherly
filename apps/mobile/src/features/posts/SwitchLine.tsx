import { StyleSheet, Switch, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/theme/theme';

interface SwitchLineProps {
  label: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
}

/** A choice on one line of a post that is being written: the words, and the switch right after them. */
export function SwitchLine({ label, value, onValueChange }: SwitchLineProps) {
  const { colors } = useTheme();
  return (
    <View style={styles.line}>
      <AppText style={styles.label}>{label}</AppText>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: colors.border, true: colors.primary }}
        thumbColor="#FFFFFF"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  label: { flexShrink: 1 },
});
