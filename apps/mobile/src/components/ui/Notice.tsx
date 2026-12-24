import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/theme';
import { AppText } from './AppText';

interface NoticeProps {
  message: string;
  title?: string;
  tone?: 'error' | 'info' | 'success';
}

/** Inline message under a form or at the top of a screen. Plain information sits on a soft tint. */
export function Notice({ title, message, tone = 'info' }: NoticeProps) {
  const { colors, radius } = useTheme();
  const colour =
    tone === 'error' ? colors.danger : tone === 'success' ? colors.success : colors.primary;
  const icon =
    tone === 'error'
      ? 'alert-circle'
      : tone === 'success'
        ? 'checkmark-circle'
        : 'information-circle-outline';

  return (
    <View
      accessibilityRole="alert"
      style={[
        styles.box,
        {
          borderColor: colour,
          borderRadius: radius.md,
          backgroundColor:
            tone === 'error'
              ? colors.dangerSoft
              : tone === 'info'
                ? colors.primarySoft
                : colors.surface,
        },
      ]}
    >
      <Ionicons name={icon} size={20} color={colour} />
      <View style={styles.text}>
        {title ? <AppText variant="bodyStrong">{title}</AppText> : null}
        <AppText color={title ? 'textSecondary' : tone === 'error' ? 'danger' : 'text'}>
          {message}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', gap: 10, padding: 12, borderWidth: 1, alignItems: 'flex-start' },
  text: { flex: 1 },
});
