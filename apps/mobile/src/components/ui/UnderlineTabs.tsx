import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/theme';
import { AppText } from './AppText';

interface UnderlineTabsProps<T extends string> {
  tabs: readonly T[];
  selected: T;
  label: (tab: T) => string;
  onSelect: (tab: T) => void;
  /** Space before the first tab, so the line starts where the screen's content does. */
  inset?: number;
}

/** Text tabs that share the width, with a bar under the chosen one; they scroll when they do not fit. */
export function UnderlineTabs<T extends string>({
  tabs,
  selected,
  label,
  onSelect,
  inset = 0,
}: UnderlineTabsProps<T>) {
  const { colors, layout, fontFamily } = useTheme();

  return (
    <View style={[styles.row, { marginStart: inset, borderBottomColor: colors.border }]}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tabs}
      >
        {tabs.map((tab) => {
          const active = tab === selected;
          return (
            <Pressable
              key={tab}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => onSelect(tab)}
              style={[
                styles.tab,
                {
                  minHeight: layout.minTouchTarget,
                  borderBottomColor: active ? colors.primary : 'transparent',
                },
              ]}
            >
              <AppText
                color={active ? 'primary' : 'textSecondary'}
                style={{ fontFamily: active ? fontFamily.bold : fontFamily.semibold }}
              >
                {label(tab)}
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { borderBottomWidth: 1 },
  tabs: { flexGrow: 1 },
  // Each as wide as its word, and what is left over is shared.
  tab: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    borderBottomWidth: 3,
  },
});
