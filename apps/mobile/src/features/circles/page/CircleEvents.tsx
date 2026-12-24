import { type Href, router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { EventCard } from '@/features/events/EventCard';
import { useEvents } from '@/features/events/queries';
import { CirclePlans } from '@/features/plans/PlanLists';
import { flattenPages } from '@/lib/paging';

/** The Events tab: what is coming, what has been, and the smaller plans of its members. */
export function CircleEvents({ circleId, canPost }: { circleId: string; canPost: boolean }) {
  const { t } = useTranslation();
  const upcoming = useEvents({ circleId });
  const past = useEvents({ circleId, when: 'past' });
  const lists = { upcoming, past };

  return (
    <View style={styles.section}>
      {(['upcoming', 'past'] as const).map((when) => {
        const items = flattenPages(lists[when].data);
        return (
          <View key={when} style={styles.section}>
            <View style={styles.countRow}>
              <AppText variant="heading" style={styles.flex}>
                {t(`circles.events.${when}`)}
              </AppText>
              <AppText color="textSecondary">
                {items.length}
                {lists[when].hasNextPage ? '+' : ''}
              </AppText>
            </View>
            {items.length === 0 ? (
              <AppText color="textSecondary">{t(`circles.events.${when}Empty`)}</AppText>
            ) : null}
            {items.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </View>
        );
      })}
      {canPost ? (
        <Button
          variant="secondary"
          label={t('events.makeInCircle')}
          onPress={() => router.push(`/events/new?circleId=${circleId}` as Href)}
        />
      ) : null}
      <CirclePlans circleId={circleId} canPost={canPost} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  section: { gap: 10 },
  countRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
