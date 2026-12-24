/**
 * Design tokens. Every colour, size and font in the app comes from here, so a
 * re-skin (or the final brand colours) is a one-file change.
 *
 * Light values were sampled from the reference UI. Dark values are a first
 * pass and get checked against the reference dark screens in Phase 1.
 */
export type ColorScheme = 'light' | 'dark';

export interface ColorTokens {
  background: string;
  surface: string;
  surfaceMuted: string;
  /** A quiet filled button: something you may do, beside the thing you probably want. */
  buttonMuted: string;
  border: string;
  text: string;
  textSecondary: string;
  textOnPrimary: string;
  primary: string;
  primaryPressed: string;
  /** Where the create button's shine starts. */
  primaryLight: string;
  primarySoft: string;
  /** The thin line around something in `primarySoft`. */
  primaryEdge: string;
  accentBlue: string;
  accentPink: string;
  /** Rating stars. */
  accentStar: string;
  /** The tick of a checked photo. */
  verified: string;
  danger: string;
  /** Behind a destructive button that still asks before it acts. */
  dangerSoft: string;
  dangerEdge: string;
  success: string;
  successSoft: string;
  /** A choice left at its riskier setting: orange text on a pale ground. */
  warning: string;
  warningSoft: string;
  /** Meet Premium: its ink, its pale ground, and the fill of its button. */
  premium: string;
  premiumSoft: string;
  premiumFill: string;
  /** Alternating rows of the event schedule; white text sits on them. */
  scheduleA: string;
  scheduleB: string;
  /** A second big button beside a purple one, such as the way into a chat; white text on it. */
  deep: string;
  /** The dark bar of a voice room, a button on it, and one that is switched on. */
  dock: string;
  dockButton: string;
  dockLit: string;
  overlay: string;
  /** Pastel tiles behind the icons of the create menu. */
  tilePeach: string;
  tileLavender: string;
  tileMint: string;
  tileBlue: string;
  tilePink: string;
}

export const colors: Record<ColorScheme, ColorTokens> = {
  light: {
    background: '#FAF7F2',
    surface: '#FFFFFF',
    surfaceMuted: '#F3EEE6',
    buttonMuted: '#E9E7ED',
    border: '#E8E2D9',
    text: '#16141C',
    textSecondary: '#6E6A76',
    textOnPrimary: '#FFFFFF',
    primary: '#6B4FD8',
    primaryPressed: '#5A3FC4',
    primaryLight: '#A78BFA',
    primarySoft: '#ECE8FB',
    primaryEdge: '#BBAEF0',
    accentBlue: '#A2B1FF',
    accentPink: '#FFB1D0',
    accentStar: '#F5A623',
    verified: '#1F7AE0',
    danger: '#D93A3A',
    dangerSoft: '#FCE8E8',
    dangerEdge: '#E99C9C',
    success: '#2E9E6B',
    successSoft: '#DFF3E9',
    warning: '#B84A24',
    warningSoft: '#FDE8DF',
    premium: '#7A4F0A',
    premiumSoft: '#FFF6E2',
    premiumFill: '#FFD074',
    scheduleA: '#6E5E8C',
    scheduleB: '#7F5A70',
    deep: '#153151',
    dock: '#1E1E30',
    dockButton: '#37374D',
    dockLit: '#E9EAF8',
    overlay: 'rgba(22, 20, 28, 0.45)',
    tilePeach: '#FFC9A8',
    tileLavender: '#D9CDFA',
    tileMint: '#A6E3C8',
    tileBlue: '#BBCBFF',
    tilePink: '#FFB3C7',
  },
  dark: {
    background: '#0E0D13',
    surface: '#18171F',
    surfaceMuted: '#22212B',
    buttonMuted: '#2C2A36',
    border: '#2E2C39',
    text: '#F6F3EE',
    textSecondary: '#A29EAD',
    textOnPrimary: '#FFFFFF',
    primary: '#8A72F0',
    primaryPressed: '#7A62E0',
    primaryLight: '#B5A3FF',
    primarySoft: '#2A2542',
    primaryEdge: '#54488F',
    accentBlue: '#7F90E8',
    accentPink: '#E58FB2',
    accentStar: '#F5B94A',
    verified: '#5AA5FF',
    danger: '#F06A6A',
    dangerSoft: '#3A2126',
    dangerEdge: '#8A4147',
    success: '#4CC38A',
    successSoft: '#1C352A',
    warning: '#F08A63',
    warningSoft: '#3A241B',
    premium: '#FFD074',
    premiumSoft: '#322714',
    premiumFill: '#8A5F12',
    scheduleA: '#453A5C',
    scheduleB: '#54394A',
    deep: '#24507F',
    dock: '#24243A',
    dockButton: '#3D3D56',
    dockLit: '#E9EAF8',
    overlay: 'rgba(0, 0, 0, 0.6)',
    tilePeach: '#5A3D2E',
    tileLavender: '#3B3366',
    tileMint: '#23483A',
    tileBlue: '#2C3766',
    tilePink: '#5A2E40',
  },
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

export const radius = {
  sm: 10,
  md: 16,
  lg: 24,
  xl: 32,
  pill: 999,
} as const;

export const fontFamily = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  extrabold: 'PlusJakartaSans_800ExtraBold',
} as const;

export type FontWeightName = keyof typeof fontFamily;

export interface TextStyleToken {
  fontSize: number;
  lineHeight: number;
  weight: FontWeightName;
  uppercase?: boolean;
  letterSpacing?: number;
}

export const typography = {
  display: { fontSize: 30, lineHeight: 36, weight: 'extrabold' },
  title: { fontSize: 22, lineHeight: 28, weight: 'bold' },
  heading: { fontSize: 18, lineHeight: 24, weight: 'semibold' },
  body: { fontSize: 15, lineHeight: 22, weight: 'regular' },
  bodyStrong: { fontSize: 15, lineHeight: 22, weight: 'semibold' },
  button: { fontSize: 16, lineHeight: 20, weight: 'semibold' },
  caption: { fontSize: 13, lineHeight: 18, weight: 'medium' },
  /** Under a picture in a tight row. */
  small: { fontSize: 12, lineHeight: 16, weight: 'semibold' },
  label: { fontSize: 12, lineHeight: 16, weight: 'semibold', uppercase: true, letterSpacing: 0.4 },
} as const satisfies Record<string, TextStyleToken>;

export type TextVariant = keyof typeof typography;

export const layout = {
  screenPadding: 16,
  tabBarHeight: 76,
  meetButtonSize: 76,
  meetButtonLift: 30,
  minTouchTarget: 44,
} as const;

export const shadow = {
  card: {
    shadowColor: '#16141C',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  floating: {
    shadowColor: '#6B4FD8',
    shadowOpacity: 0.25,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
} as const;
