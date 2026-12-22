import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { type Href, router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { cityName } from '@/lib/city';
import { useTheme } from '@/theme/theme';
import { mediaSource } from '@/lib/media';
import { rupees } from './logic';
import type { EventCard as Event } from './queries';

export const openEvent = (id: string) => router.push(`/events/${id}` as Href);

/** "Thu, 24 Dec, 6:00 PM" in the app's language. */
export function useEventTime(): (iso: string) => string {
  const { i18n } = useTranslation();
  return (iso) =>
    new Date(iso).toLocaleString(i18n.language, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
    });
}

/** One event: its picture with the price on it, then what, when, where and who. */
export function EventCard({ event }: { event: Event }) {
  const { colors, radius, shadow } = useTheme();
  const { t } = useTranslation();
  const time = useEventTime();
  const price =
    event.fromPriceMinor === null
      ? t('events.free')
      : t('events.from', { price: rupees(event.fromPriceMinor) });
  const mine = event.myStatus !== 'none' && event.myStatus !== 'cancelled';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${event.title}. ${time(event.startsAt)}. ${price}`}
      onPress={() => openEvent(event.id)}
      style={[
        styles.card,
        shadow.card,
        { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.lg },
      ]}
    >
      <View>
        <Image
          source={mediaSource(event.coverUrl)}
          style={[styles.cover, { backgroundColor: colors.surfaceMuted }]}
          contentFit="cover"
          recyclingKey={event.id}
        />
        <View style={[styles.price, { backgroundColor: colors.surface }]}>
          <AppText variant="caption" color="primary">
            {price}
          </AppText>
        </View>
        {event.isFeatured ? (
          <View style={[styles.featured, { backgroundColor: colors.primary }]}>
            <AppText variant="label" color="textOnPrimary">
              {t('events.featured')}
            </AppText>
          </View>
        ) : null}
        {event.status !== 'PUBLISHED' ? (
          <View style={[styles.state, { backgroundColor: colors.overlay }]}>
            <AppText variant="label" color="textOnPrimary">
              {t(`events.status.${event.status}`)}
            </AppText>
          </View>
        ) : null}
      </View>
      <View style={styles.body}>
        <AppText variant="label" color="primary">
          {time(event.startsAt)}
        </AppText>
        <AppText variant="heading" numberOfLines={2}>
          {event.title}
        </AppText>
        <View style={styles.line}>
          <Ionicons name="location-outline" size={15} color={colors.textSecondary} />
          <AppText variant="caption" color="textSecondary" numberOfLines={1} style={styles.flex}>
            {event.area} · {cityName(event.city)}
          </AppText>
        </View>
        <View style={styles.line}>
          <Ionicons name="people-outline" size={15} color={colors.textSecondary} />
          <AppText variant="caption" color="textSecondary" numberOfLines={1} style={styles.flex}>
            {t('events.going', { count: event.attendeeCount })}
            {event.host ? ` · ${event.host.displayName}` : ''}
          </AppText>
          {mine ? (
            <AppText variant="caption" color="primary">
              {t(`events.my.${event.myStatus}`)}
            </AppText>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, overflow: 'hidden' },
  cover: { width: '100%', height: 150 },
  price: {
    position: 'absolute',
    top: 10,
    end: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  featured: {
    position: 'absolute',
    top: 10,
    start: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  state: {
    position: 'absolute',
    bottom: 10,
    start: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  body: { padding: 14, gap: 4 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  flex: { flex: 1 },
});
