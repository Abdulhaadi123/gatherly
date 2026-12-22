import { type Href, router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { flattenPages } from '@/lib/paging';
import { EventCard } from './EventCard';
import { useEvents } from './queries';

const SHOWN = 5;

/** Home's look ahead: the next few events in my city, with ways to all of them and to mine. */
export function HomeEvents() {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const events = flattenPages(useEvents().data).slice(0, SHOWN);
  if (events.length === 0) return null;
  const card = Math.round(width * 0.72);

  const link = (label: string, to: string) => (
    <Pressable accessibilityRole="button" onPress={() => router.push(to as Href)} hitSlop={8}>
      <AppText variant="bodyStrong" color="primary">
        {label}
      </AppText>
    </Pressable>
  );

  return (
    <View style={styles.section}>
      <View style={styles.title}>
        <AppText variant="heading" style={styles.flex}>
          {t('events.upcoming')}
        </AppText>
        {link(t('events.mine'), '/tickets')}
        {link(t('events.seeAll'), '/discover?tab=events')}
      </View>
      <ScrollView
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
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  title: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  flex: { flex: 1 },
  row: { gap: 12, paddingBottom: 4 },
});
