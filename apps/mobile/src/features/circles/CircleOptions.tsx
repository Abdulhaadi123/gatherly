import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { I18nManager, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { EventPoster } from '@/features/events/EventPoster';
import { useEvents } from '@/features/events/queries';
import { useMe } from '@/features/profile/queries';
import { cityName } from '@/lib/city';
import { flattenPages } from '@/lib/paging';
import { useTheme } from '@/theme/theme';

const WEEK_MS = 7 * 24 * 60 * 60_000;
const POSTER = 150;
const SHOWN = 8;

/** What the options button on the Circles tab opens: make one, and this week's events. */
export function CircleOptions() {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const city = useMe().data?.city;
  const events = useEvents();
  const [openedAt] = useState(() => Date.now());
  const week = flattenPages(events.data)
    .filter((e) => Date.parse(e.startsAt) - openedAt < WEEK_MS)
    .slice(0, SHOWN);
  const inset = { paddingHorizontal: layout.screenPadding };

  return (
    <View style={styles.wrap}>
      <Pressable
        accessibilityRole="button"
        hitSlop={8}
        onPress={() => router.push('/circles/new')}
        style={inset}
      >
        <AppText variant="bodyStrong" color="primary">
          {t('circles.startOne')}
        </AppText>
      </Pressable>

      {week.length > 0 ? (
        <>
          <View style={[styles.row, inset]}>
            <AppText variant="heading" style={styles.flex}>
              {t('circles.thisWeek', { city: city ? cityName(city) : t('plans.empty.yourCity') })}
            </AppText>
            <Pressable
              accessibilityRole="button"
              hitSlop={8}
              onPress={() => router.setParams({ tab: 'events' })}
              style={styles.seeAll}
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
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[styles.strip, inset]}
          >
            {week.map((event) => (
              <EventPoster key={event.id} event={event} width={POSTER} />
            ))}
          </ScrollView>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12, paddingBottom: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1 },
  seeAll: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  strip: { gap: 10 },
});
