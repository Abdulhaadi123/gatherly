import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { useTheme } from '@/theme/theme';

interface EmptyProps {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  body?: string;
  action?: string;
  onAction?: () => void;
}

/** A centred picture, a few words and one thing to do. */
export function Empty({ icon, title, body, action, onAction }: EmptyProps) {
  const { colors } = useTheme();
  return (
    <View style={styles.box}>
      <View style={[styles.circle, { backgroundColor: colors.primarySoft }]}>
        <Ionicons name={icon} size={36} color={colors.primary} />
      </View>
      <AppText variant="title" align="center">
        {title}
      </AppText>
      {body ? (
        <AppText color="textSecondary" align="center">
          {body}
        </AppText>
      ) : null}
      {action && onAction ? <Button compact label={action} onPress={onAction} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  circle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
