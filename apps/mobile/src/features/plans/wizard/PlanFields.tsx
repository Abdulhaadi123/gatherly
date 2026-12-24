import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { useTheme } from '@/theme/theme';
import { MAX_FRIENDS_COUNT, dayOptions, parseDay } from '../logic';

interface FriendsCountProps {
  count: number;
  onChange: (count: number) => void;
}

/** How many friends come along: fewer, more. */
export function FriendsCount({ count, onChange }: FriendsCountProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const step = (by: 1 | -1, end: number) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(by > 0 ? 'plans.create.more' : 'plans.create.fewer')}
      disabled={count === end}
      onPress={() => onChange(count + by)}
      hitSlop={8}
    >
      <Ionicons
        name={by > 0 ? 'add-circle-outline' : 'remove-circle-outline'}
        size={34}
        color={count === end ? colors.border : colors.primary}
      />
    </Pressable>
  );
  return (
    <Card style={styles.stepper}>
      <View style={styles.flex}>
        <AppText variant="bodyStrong">{t('plans.create.friendsCount')}</AppText>
        <AppText variant="caption" color="textSecondary">
          {count === 0 ? t('plans.create.justMe') : t('plans.bringing', { count })}
        </AppText>
      </View>
      {step(-1, 0)}
      <AppText variant="heading" style={styles.count} align="center">
        {count}
      </AppText>
      {step(1, MAX_FRIENDS_COUNT)}
    </Card>
  );
}

interface DayFieldProps {
  /** Null = any day. */
  day: string | null;
  onChange: (day: string | null) => void;
}

/** Today, the next six days, or any day. */
export function DayField({ day: chosen, onChange }: DayFieldProps) {
  const { colors, radius } = useTheme();
  const { t, i18n } = useTranslation();
  const nameOf = (day: string, index: number) => {
    if (index === 0) return t('plans.create.today');
    if (index === 1) return t('plans.create.tomorrow');
    return parseDay(day).toLocaleDateString(i18n.language, { weekday: 'short', day: 'numeric' });
  };
  const tiles = [
    ...dayOptions(new Date()).map((day, index) => ({ day, label: nameOf(day, index) })),
    { day: null, label: t('plans.anyDay') },
  ];
  return (
    <>
      <AppText variant="bodyStrong">{t('plans.create.dayLabel')}</AppText>
      <View style={styles.days}>
        {tiles.map(({ day, label }) => {
          const selected = chosen === day;
          return (
            <Pressable
              key={day ?? 'any'}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              onPress={() => onChange(day)}
              style={[
                styles.day,
                {
                  borderRadius: radius.md,
                  borderColor: selected ? colors.primary : colors.border,
                  backgroundColor: selected ? colors.primarySoft : colors.surface,
                },
              ]}
            >
              <AppText variant="bodyStrong" color={selected ? 'primary' : 'text'} align="center">
                {label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  count: { minWidth: 28 },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  day: {
    width: '31%',
    flexGrow: 1,
    minHeight: 48,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
});
