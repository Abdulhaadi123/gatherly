import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/theme/theme';
import type { ColorTokens } from '@/theme/tokens';
import { AppText } from './ui/AppText';

/** Where the people stand around the middle of the mark, as parts of its size. */
const PEOPLE = [
  { top: 0.17, start: 0.38 },
  { top: 0.54, start: 0.17 },
  { top: 0.54, start: 0.59 },
] as const;

interface BrandProps {
  color?: keyof ColorTokens;
  /** Height of the mark; the name follows it. */
  size?: number;
}

/** Our mark (three people around one spot) with the app's name beside it. */
export function Brand({ color = 'text', size = 30 }: BrandProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const dot = size * 0.24;

  return (
    <View style={styles.row} accessibilityRole="header" accessible>
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size * 0.32,
          experimental_backgroundImage: `linear-gradient(135deg, ${colors.primaryLight}, ${colors.primary})`,
        }}
      >
        {PEOPLE.map((place) => (
          <View
            key={`${place.top}-${place.start}`}
            style={{
              position: 'absolute',
              top: place.top * size,
              start: place.start * size,
              width: dot,
              height: dot,
              borderRadius: dot / 2,
              backgroundColor: colors.textOnPrimary,
            }}
          />
        ))}
      </View>
      <AppText variant="heading" color={color}>
        {t('app.name')}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
