import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/theme/theme';

export interface Attachment {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
}

/** What "+" offers: a card of round buttons above the box to write in. */
export function AttachStrip({ items }: { items: Attachment[] }) {
  const { colors, radius, shadow } = useTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={[
        styles.card,
        shadow.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderRadius: radius.lg,
        },
      ]}
      contentContainerStyle={styles.row}
    >
      {items.map(({ icon, label, onPress }) => (
        <Pressable
          key={label}
          accessibilityRole="button"
          accessibilityLabel={label}
          onPress={onPress}
          style={({ pressed }) => [styles.item, { opacity: pressed ? 0.6 : 1 }]}
        >
          <View style={[styles.round, { backgroundColor: colors.primarySoft }]}>
            <Ionicons name={icon} size={24} color={colors.primary} />
          </View>
          <AppText variant="small" numberOfLines={1}>
            {label}
          </AppText>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: { flexGrow: 0, borderWidth: StyleSheet.hairlineWidth },
  row: { gap: 12, paddingHorizontal: 12, paddingVertical: 12 },
  item: { alignItems: 'center', gap: 5, minWidth: 62 },
  round: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
