import { type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/theme';

interface ScreenProps {
  children: ReactNode;
  /** Scroll the content. Off for screens that manage their own list. */
  scroll?: boolean;
  /** Reserve room for the floating tab bar at the bottom. */
  tabBarSpace?: boolean;
  /** Render this above the scrolling content (header). */
  header?: ReactNode;
}

export function Screen({ children, scroll = true, tabBarSpace = true, header }: ScreenProps) {
  const { colors, layout } = useTheme();
  const insets = useSafeAreaInsets();
  const bottom = tabBarSpace
    ? layout.tabBarHeight + layout.meetButtonLift + insets.bottom
    : insets.bottom;

  const content = { paddingHorizontal: layout.screenPadding, paddingBottom: bottom };

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      {header}
      {scroll ? (
        <ScrollView
          contentContainerStyle={content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.fill, content]}>{children}</View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  fill: { flex: 1 },
});
