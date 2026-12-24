import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import type { TabTriggerSlotProps } from 'expo-router/ui';
import { type ReactNode } from 'react';
import { Pressable, type PressableProps, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/theme';
import { mediaSource } from '@/lib/media';
import { AppText } from './ui/AppText';

type IconName = keyof typeof Ionicons.glyphMap;

/**
 * Bottom bar: a sheet lying over the screens, with four tabs and the raised round "Meet" button in
 * the middle. Screens leave `tabBarHeight + meetButtonLift` free below their content.
 * Row direction flips by itself in right-to-left languages.
 */
export function TabBarContainer({ children }: { children?: ReactNode }) {
  const { colors, layout } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: colors.background,
          borderColor: colors.border,
          height: layout.tabBarHeight + insets.bottom,
          paddingBottom: insets.bottom,
        },
      ]}
    >
      {children}
    </View>
  );
}

interface TabButtonProps extends TabTriggerSlotProps {
  label: string;
  icon: IconName;
  iconActive: IconName;
  badge?: number;
  /** A picture shown instead of the icon (my own, on the Profile tab). */
  avatarUri?: string;
}

export function TabButton({
  label,
  icon,
  iconActive,
  isFocused,
  badge,
  avatarUri,
  ...rest
}: TabButtonProps) {
  const { colors, fontFamily } = useTheme();
  const tint = isFocused ? colors.primary : colors.textSecondary;
  // Expo Router injects onPress/href/ref. Its ref type and React Native's Pressable
  // ref type differ only in typings, so the props are re-typed as plain PressableProps.
  const pressable = rest as PressableProps;

  return (
    <Pressable
      {...pressable}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!isFocused }}
      style={styles.tab}
    >
      {avatarUri ? (
        <Image
          source={mediaSource(avatarUri)}
          style={[styles.avatar, { borderColor: isFocused ? colors.primary : colors.border }]}
          contentFit="cover"
        />
      ) : (
        <Ionicons name={isFocused ? iconActive : icon} size={26} color={tint} />
      )}
      <AppText variant="caption" style={{ color: tint, fontFamily: fontFamily.semibold }}>
        {label}
      </AppText>
      {badge ? <View style={[styles.dot, { backgroundColor: colors.danger }]} /> : null}
    </Pressable>
  );
}

/** Centre button. Sits above the bar edge, with a soft purple glow. */
export function MeetButton({
  label,
  isFocused,
  badge,
  ...rest
}: Omit<TabButtonProps, 'icon' | 'iconActive'>) {
  const { colors, layout, shadow, fontFamily } = useTheme();
  const size = layout.meetButtonSize;
  const pressable = rest as PressableProps;

  return (
    <View style={[styles.meetSlot, { width: size + 24 }]}>
      <Pressable
        {...pressable}
        accessibilityRole="tab"
        accessibilityLabel={label}
        accessibilityState={{ selected: !!isFocused }}
        style={[
          styles.meet,
          shadow.floating,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            marginTop: -layout.meetButtonLift,
            backgroundColor: colors.surface,
            borderColor: isFocused ? colors.primary : colors.border,
          },
        ]}
      >
        <View style={[styles.meetInner, { backgroundColor: colors.primarySoft }]}>
          <Ionicons name="people" size={30} color={colors.primary} />
        </View>
        {badge ? (
          <View style={[styles.meetBadge, { backgroundColor: colors.accentPink }]}>
            <AppText variant="label" style={styles.meetBadgeText}>
              {badge}
            </AppText>
          </View>
        ) : null}
      </Pressable>
      <AppText
        variant="caption"
        style={{
          color: isFocused ? colors.primary : colors.textSecondary,
          fontFamily: fontFamily.semibold,
        }}
      >
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    bottom: 0,
    start: 0,
    end: 0,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderBottomWidth: 0,
    boxShadow: '0px -4px 20px rgba(22, 20, 28, 0.08)',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 8,
    paddingTop: 6,
  },
  avatar: { width: 26, height: 26, borderRadius: 13, borderWidth: 2 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, minHeight: 56 },
  dot: { position: 'absolute', top: 6, end: '28%', width: 8, height: 8, borderRadius: 4 },
  meetSlot: { alignItems: 'center', justifyContent: 'center', gap: 2 },
  meet: { alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  meetInner: {
    width: '78%',
    height: '78%',
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meetBadge: {
    position: 'absolute',
    top: -2,
    end: -2,
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  meetBadgeText: { lineHeight: 14, fontSize: 11 },
});
