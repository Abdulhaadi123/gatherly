import { createContext, type ReactNode, useContext, useMemo } from 'react';
import { useColorScheme } from 'react-native';
import {
  type ColorScheme,
  type ColorTokens,
  colors,
  fontFamily,
  layout,
  radius,
  shadow,
  spacing,
  typography,
} from './tokens';

export interface Theme {
  scheme: ColorScheme;
  colors: ColorTokens;
  spacing: typeof spacing;
  radius: typeof radius;
  typography: typeof typography;
  fontFamily: typeof fontFamily;
  layout: typeof layout;
  shadow: typeof shadow;
}

const ThemeContext = createContext<Theme | null>(null);

interface ThemeProviderProps {
  children: ReactNode;
  /** Force a scheme (user setting, tests). Omit to follow the phone. */
  scheme?: ColorScheme;
}

export function ThemeProvider({ children, scheme: forced }: ThemeProviderProps) {
  const system = useColorScheme();
  const scheme: ColorScheme = forced ?? (system === 'dark' ? 'dark' : 'light');

  const theme = useMemo<Theme>(
    () => ({
      scheme,
      colors: colors[scheme],
      spacing,
      radius,
      typography,
      fontFamily,
      layout,
      shadow,
    }),
    [scheme],
  );

  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error('useTheme must be used inside <ThemeProvider>');
  return theme;
}
