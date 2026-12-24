import { type Href, router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/theme/theme';
import { useActivity } from './queries';

const STATS: { key: 'events' | 'circles' | 'people' | 'photos'; opens?: Href }[] = [
  { key: 'events', opens: '/tickets?tab=past' as Href },
  { key: 'circles' },
  { key: 'people', opens: '/connections' },
  { key: 'photos' },
];

/** How much there is of each thing: events I had a seat at, and pictures I shared from them. */
export function ActivityStats() {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  const { data } = useActivity();
  return (
    <View style={styles.row}>
      {STATS.map(({ key, opens }) => (
        <Pressable
          key={key}
          accessibilityRole={opens ? 'button' : 'text'}
          disabled={!opens}
          onPress={() => opens && router.push(opens)}
          style={[
            styles.stat,
            {
              borderColor: colors.border,
              backgroundColor: colors.surface,
              borderRadius: radius.md,
            },
          ]}
        >
          <AppText variant="title">{data?.[key] ?? '–'}</AppText>
          <AppText variant="caption" color="textSecondary">
            {t(`activity.stats.${key}`)}
          </AppText>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, alignItems: 'center', paddingVertical: 12, borderWidth: 1 },
});
