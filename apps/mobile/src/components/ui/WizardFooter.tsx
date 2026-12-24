import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/theme';
import { Button } from './Button';

interface WizardFooterProps {
  next: { label: string; onPress: () => void; loading?: boolean; disabled?: boolean };
  back?: { label: string; onPress: () => void };
  /** Inside the page, under the last field, with the way back beside it. */
  inline?: boolean;
}

/** The way forward across the full width, with the way back under it. */
export function WizardFooter({ next, back, inline = false }: WizardFooterProps) {
  const { layout } = useTheme();
  const insets = useSafeAreaInsets();
  const backwards = back ? (
    <Button variant="secondary" {...back} tight={inline} disabled={next.loading === true} />
  ) : null;

  if (inline)
    return (
      <View style={styles.row}>
        {backwards ? <View style={styles.half}>{backwards}</View> : null}
        <View style={styles.half}>
          <Button {...next} tight={back !== undefined} />
        </View>
      </View>
    );

  return (
    <View
      style={[
        styles.footer,
        { paddingHorizontal: layout.screenPadding, paddingBottom: insets.bottom + 10 },
      ]}
    >
      <Button {...next} />
      {backwards}
    </View>
  );
}

const styles = StyleSheet.create({
  footer: { gap: 8, paddingTop: 10 },
  row: { flexDirection: 'row', gap: 10 },
  half: { flex: 1 },
});
