import { type ReactNode } from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';
import { useTheme } from '@/theme/theme';

interface CardProps extends ViewProps {
  children: ReactNode;
  /** Soft drop shadow (feed cards). Off for flat inset cards. */
  elevated?: boolean;
}

/** White rounded surface with a hairline border, the base of every list item. */
export function Card({ children, elevated = false, style, ...rest }: CardProps) {
  const { colors, radius, shadow } = useTheme();
  return (
    <View
      {...rest}
      style={[
        styles.base,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderRadius: radius.lg,
        },
        elevated ? shadow.card : null,
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: { borderWidth: 1, padding: 16 },
});
