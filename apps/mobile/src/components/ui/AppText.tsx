import { type ReactNode } from 'react';
import { Text, type TextProps, type TextStyle } from 'react-native';
import { useTheme } from '@/theme/theme';
import type { ColorTokens, TextVariant } from '@/theme/tokens';

export interface AppTextProps extends TextProps {
  variant?: TextVariant;
  color?: keyof ColorTokens;
  align?: TextStyle['textAlign'];
  children?: ReactNode;
}

/** The only way to render text: font, size and colour always come from the theme. */
export function AppText({
  variant = 'body',
  color = 'text',
  align,
  style,
  children,
  ...rest
}: AppTextProps) {
  const theme = useTheme();
  const token = theme.typography[variant];

  return (
    <Text
      {...rest}
      style={[
        {
          color: theme.colors[color],
          fontFamily: theme.fontFamily[token.weight],
          fontSize: token.fontSize,
          lineHeight: token.lineHeight,
          ...('uppercase' in token && token.uppercase
            ? { textTransform: 'uppercase' as const }
            : {}),
          ...('letterSpacing' in token ? { letterSpacing: token.letterSpacing } : {}),
          ...(align ? { textAlign: align } : {}),
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}
