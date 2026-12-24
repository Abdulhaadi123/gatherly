import Ionicons from '@expo/vector-icons/Ionicons';
import { type Href, router } from 'expo-router';
import { useState } from 'react';
import {
  I18nManager,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Chip } from '@/components/ui/Chip';
import { flattenPages } from '@/lib/paging';
import { useTheme } from '@/theme/theme';
import { EventCard } from './EventCard';
import { mineUpcoming } from './logic';
import { useEvents, useHostedEvents } from './queries';

const SHOWN = 5;
type Which = 'upcoming' | 'mine';

/** Home's look ahead: the next events in my city, or the ones I am part of. */
export function HomeEvents() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const [which, setWhich] = useState<Which>('upcoming');
  const city = flattenPages(useEvents().data);
  const going = flattenPages(useEvents({ going: true }, which === 'mine').data);
  const hosted = flattenPages(useHostedEvents(which === 'mine').data);
  if (city.length === 0) return null;

  const events = (which === 'mine' ? mineUpcoming(going, hosted) : city).slice(0, SHOWN);
  const card = Math.round(width * 0.72);

  return (
    <View style={styles.section}>
      <View style={styles.title}>
        <AppText variant="title" style={styles.flex}>
          {t('events.heading')}
        </AppText>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/discover?tab=events' as Href)}
          hitSlop={10}
          style={styles.all}
        >
          <AppText variant="bodyStrong" color="primary">
            {t('events.seeAll')}
          </AppText>
          <Ionicons
            name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'}
            size={16}
            color={colors.primary}
          />
        </Pressable>
      </View>
      <View style={styles.pills}>
        {(['upcoming', 'mine'] as const).map((key) => (
          <Chip
            key={key}
            soft
            label={t(`events.home.${key}`)}
            selected={which === key}
            onPress={() => setWhich(key)}
          />
        ))}
      </View>
      {events.length === 0 ? (
        <AppText color="textSecondary">{t('events.empty.going')}</AppText>
      ) : (
        <ScrollView
          key={which}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.row}
        >
          {events.map((event) => (
            <View key={event.id} style={{ width: card }}>
              <EventCard event={event} />
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  title: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  all: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  pills: { flexDirection: 'row', gap: 6 },
  flex: { flex: 1 },
  row: { gap: 12, paddingBottom: 4 },
});
