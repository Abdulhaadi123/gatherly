import { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/theme';
import { AppText } from './AppText';

interface SectionProps {
  title: string;
  /** A line under the title saying what the section is for. */
  help?: string;
  children?: ReactNode;
}

/** A part of a long form, set off by a rule above it. */
export function Section({ title, help, children }: SectionProps) {
  const { colors } = useTheme();
  return (
    <View style={[styles.section, { borderTopColor: colors.border }]}>
      <View style={styles.head}>
        <AppText variant="heading" accessibilityRole="header">
          {title}
        </AppText>
        {help ? (
          <AppText variant="caption" color="textSecondary">
            {help}
          </AppText>
        ) : null}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 14, paddingTop: 18, borderTopWidth: StyleSheet.hairlineWidth },
  head: { gap: 4 },
});
