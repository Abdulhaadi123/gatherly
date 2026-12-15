import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/theme';
import { AppText } from './AppText';

interface NoticeProps {
  message: string;
  tone?: 'error' | 'info' | 'success';
}

/** Inline message under a form or at the top of a screen. */
export function Notice({ message, tone = 'info' }: NoticeProps) {
  const { colors, radius } = useTheme();
  const colour =
    tone === 'error' ? colors.danger : tone === 'success' ? colors.success : colors.primary;
  const icon =
    tone === 'error'
      ? 'alert-circle'
      : tone === 'success'
        ? 'checkmark-circle'
        : 'information-circle';

  return (
    <View
      accessibilityRole="alert"
      style={[
        styles.box,
        { borderColor: colour, borderRadius: radius.md, backgroundColor: colors.surface },
      ]}
    >
      <Ionicons name={icon} size={20} color={colour} />
      <AppText variant="body" style={styles.text}>
        {message}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', gap: 10, padding: 12, borderWidth: 1, alignItems: 'flex-start' },
  text: { flex: 1 },
});
