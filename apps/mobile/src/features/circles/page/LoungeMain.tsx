import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { cityName } from '@/lib/city';
import { useTheme } from '@/theme/theme';
import type { CircleDetail } from '../queries';

/** The first tab of a Lounge: where and since when, and what it is, said large. */
export function LoungeMain({ circle }: { circle: CircleDetail }) {
  const { colors, radius } = useTheme();
  const { t, i18n } = useTranslation();
  const since = new Date(circle.createdAt).toLocaleDateString(i18n.language, {
    month: 'short',
    year: 'numeric',
  });
  const pill = {
    borderRadius: radius.pill,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  };
  return (
    <View style={styles.block}>
      <View style={styles.pills}>
        {[`📍  ${cityName(circle.city)}`, `🌱  ${t('circles.since', { date: since })}`].map(
          (words) => (
            <View key={words} style={[styles.pill, pill]}>
              <AppText variant="bodyStrong">{words}</AppText>
            </View>
          ),
        )}
      </View>
      <View
        style={[styles.quote, { borderRadius: radius.lg, backgroundColor: colors.primarySoft }]}
      >
        <AppText variant="display" color="primary" style={styles.mark}>
          “
        </AppText>
        <AppText variant="bodyStrong" color="textSecondary">
          {t('circles.tabs.about')}
        </AppText>
        <AppText variant="title">{circle.description}</AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 20, paddingTop: 4 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  pill: { paddingHorizontal: 14, paddingVertical: 9, borderWidth: StyleSheet.hairlineWidth },
  quote: { padding: 22, gap: 6 },
  // Only the mark itself takes up room, not the empty line under it.
  mark: { fontSize: 48, lineHeight: 52, height: 30 },
});
