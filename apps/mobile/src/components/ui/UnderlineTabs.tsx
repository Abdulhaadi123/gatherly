import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/theme';
import { AppText } from './AppText';

interface UnderlineTabsProps<T extends string> {
  tabs: readonly T[];
  selected: T;
  label: (tab: T) => string;
  onSelect: (tab: T) => void;
  /** Space at both ends, so the row lines up with the screen. */
  inset?: number;
}

/** Text tabs on one line with a bar under the chosen one; they scroll when they do not fit. */
export function UnderlineTabs<T extends string>({
  tabs,
  selected,
  label,
  onSelect,
  inset = 0,
}: UnderlineTabsProps<T>) {
  const { colors, layout } = useTheme();

  return (
    <View style={[styles.row, { borderBottomColor: colors.border }]}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingHorizontal: inset }]}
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
              <AppText variant="bodyStrong" color={active ? 'primary' : 'textSecondary'}>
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
  content: { flexGrow: 1 },
  tab: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    borderBottomWidth: 3,
  },
});
