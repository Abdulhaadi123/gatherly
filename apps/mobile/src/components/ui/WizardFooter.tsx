import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/theme';
import { Button } from './Button';

interface WizardFooterProps {
  next: { label: string; onPress: () => void; loading?: boolean; disabled?: boolean };
  back?: { label: string; onPress: () => void };
}

/** The way forward across the full width, with the way back under it. */
export function WizardFooter({ next, back }: WizardFooterProps) {
  const { layout } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.footer,
        { paddingHorizontal: layout.screenPadding, paddingBottom: insets.bottom + 10 },
      ]}
    >
      <Button {...next} />
      {back ? <Button variant="secondary" {...back} disabled={next.loading === true} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  footer: { gap: 8, paddingTop: 10 },
});
