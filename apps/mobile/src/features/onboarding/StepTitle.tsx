import { StyleSheet } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/theme/theme';

/** The question a step asks. */
export function StepTitle({ children }: { children: string }) {
  const { fontFamily } = useTheme();
  return (
    <AppText
      variant="display"
      accessibilityRole="header"
      style={[styles.title, { fontFamily: fontFamily.semibold }]}
    >
      {children}
    </AppText>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 32, lineHeight: 39, letterSpacing: -0.6, marginTop: 4 },
});
