import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { type Href, router } from 'expo-router';
import { Pressable, Share, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { rupees } from '@/lib/money';
import { useTheme } from '@/theme/theme';
import { fontFamily } from '@/theme/tokens';
import { mediaSource } from '@/lib/media';
import { whenOf } from './logic';
import type { EventCard as Event } from './queries';
import { useHost } from './use-host';

export const openEvent = (id: string) => router.push(`/events/${id}` as Href);

/** An event this small is worth saying so: it is easier to walk into. */
const SMALL_GROUP = 30;

/** The ways an event's start is written, in the app's language. */
export function useEventDates() {
  const { t, i18n } = useTranslation();
  const format = (iso: string, options: Intl.DateTimeFormatOptions) =>
    new Date(iso).toLocaleString(i18n.language, options);
  const clock = (iso: string) => format(iso, { hour: 'numeric', minute: '2-digit' });
  return {
    clock,
    dayNumber: (iso: string) => format(iso, { day: 'numeric' }),
    monthShort: (iso: string) => format(iso, { month: 'short' }),
    weekday: (iso: string) => format(iso, { weekday: 'short' }),
    /** "Today", "Tomorrow", "This Thursday", or the date. */
    soon(startsAt: string, endsAt: string): string {
      const when = whenOf(startsAt, endsAt);
      if (when === 'thisWeek')
        return t('events.when.thisWeek', { day: format(startsAt, { weekday: 'long' }) });
      if (when === 'later' || when === 'ended')
        return format(startsAt, { weekday: 'short', day: 'numeric', month: 'short' });
      return t(`events.when.${when}`);
    },
  };
}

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

/** What the price tag says: "Free", or the cheapest ticket. */
export function usePriceLabel(): (event: Event) => string {
  const { t } = useTranslation();
  return (event) =>
    event.fromPriceMinor === null ? t('events.free') : rupees(event.fromPriceMinor);
}

/** A skill's name in the app's language. */
export function useSkillName() {
  const { i18n } = useTranslation();
  return (skill: { name: string; nameAr: string | null }) =>
    i18n.language.startsWith('ar') ? (skill.nameAr ?? skill.name) : skill.name;
}

/** The round "send this event to someone" button that sits on a picture. */
export function ShareEventButton({ title }: { title: string }) {
  const { t } = useTranslation();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('events.shareAction')}
      hitSlop={8}
      onPress={() => void Share.share({ message: t('events.share', { title }) })}
      style={styles.share}
    >
      <Ionicons name="paper-plane-outline" size={18} color="#FFFFFF" />
    </Pressable>
  );
}

/** One event: its date and price on the picture, then what, who, where and how soon. */
export function EventCard({ event }: { event: Event }) {
  const host = useHost(event);
  const { colors, radius, shadow } = useTheme();
  const { t } = useTranslation();
  const dates = useEventDates();
  const time = useEventTime();
  const price = usePriceLabel()(event);
  const skillName = useSkillName();
  const mine = event.myStatus !== 'none' && event.myStatus !== 'cancelled';
  const open = event.status === 'PUBLISHED';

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
        <View style={[styles.date, { backgroundColor: colors.primarySoft }]}>
          <AppText variant="title" color="primary">
            {dates.dayNumber(event.startsAt)}
          </AppText>
          <AppText variant="label" color="primary">
            {dates.monthShort(event.startsAt)}
          </AppText>
        </View>
        <View style={styles.time}>
          <AppText variant="caption" color="textOnPrimary">
            {`${dates.weekday(event.startsAt)} · ${dates.clock(event.startsAt)}`}
          </AppText>
        </View>
        <ShareEventButton title={event.title} />
        {event.isFeatured ? (
          <View style={styles.featured}>
            <Ionicons name="ribbon-outline" size={13} color={colors.textOnPrimary} />
            <AppText variant="label" color="textOnPrimary">
              {t('events.featured')}
            </AppText>
          </View>
        ) : null}
        <View
          style={[
            styles.price,
            { backgroundColor: event.isPaid ? colors.primary : colors.tileMint },
          ]}
        >
          <AppText variant="bodyStrong" color={event.isPaid ? 'textOnPrimary' : 'text'}>
            {price}
          </AppText>
        </View>
      </View>

      <View style={styles.body}>
        <AppText variant="title" numberOfLines={2}>
          {event.title}
        </AppText>
        {event.skill ? (
          <View style={styles.line}>
            <Ionicons name="school" size={15} color={colors.text} />
            <AppText variant="caption" numberOfLines={1} style={styles.flex}>
              {skillName(event.skill)}
            </AppText>
          </View>
        ) : null}
        {host ? (
          <View style={styles.line}>
            <Avatar uri={host.photoUrl} name={host.displayName} size={22} />
            <AppText color="textSecondary" numberOfLines={1} style={styles.flex}>
              {`${t('events.hostedBy')} `}
              <AppText>{host.displayName}</AppText>
            </AppText>
          </View>
        ) : null}
        <View style={styles.line}>
          <Ionicons name="location-outline" size={15} color={colors.textSecondary} />
          <AppText variant="caption" color="textSecondary" numberOfLines={1} style={styles.flex}>
            {t('events.near', { area: event.area })}
          </AppText>
        </View>
        {event.capacity !== null && event.capacity <= SMALL_GROUP ? (
          <AppText variant="caption" color="primary">
            {t('events.smallGroup')}
          </AppText>
        ) : null}
        {event.attendeeCount + event.pendingCount > 0 ? (
          <View style={styles.line}>
            <Ionicons name="people-outline" size={15} color={colors.textSecondary} />
            <AppText variant="caption" color="textSecondary" numberOfLines={1}>
              {[
                t('events.confirmedCount', { count: event.attendeeCount }),
                event.pendingCount > 0
                  ? t('events.pendingCount', { count: event.pendingCount })
                  : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </AppText>
          </View>
        ) : null}

        <View style={styles.foot}>
          <Ionicons name="time-outline" size={16} color={colors.textSecondary} />
          <AppText variant="caption" numberOfLines={1} style={styles.flex}>
            {event.status === 'CANCELLED'
              ? t('events.status.CANCELLED')
              : dates.soon(event.startsAt, event.endsAt)}
          </AppText>
          {open && !mine ? (
            <View style={[styles.join, { backgroundColor: colors.primary }]}>
              <AppText variant="caption" color="textOnPrimary" style={styles.joinText}>
                {t('events.joinEvent')}
              </AppText>
            </View>
          ) : mine ? (
            <View style={[styles.join, { backgroundColor: colors.primarySoft }]}>
              <AppText variant="caption" color="primary" style={styles.joinText}>
                {t(`events.my.${event.myStatus}`)}
              </AppText>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, overflow: 'hidden' },
  cover: { width: '100%', height: 170 },
  date: {
    position: 'absolute',
    top: 10,
    start: 10,
    minWidth: 54,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 14,
    alignItems: 'center',
  },
  time: {
    position: 'absolute',
    top: 14,
    end: 56,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.65)',
  },
  share: {
    position: 'absolute',
    top: 10,
    end: 10,
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  featured: {
    position: 'absolute',
    bottom: 10,
    start: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.65)',
  },
  price: {
    position: 'absolute',
    bottom: 10,
    end: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  body: { padding: 14, gap: 6 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 8 },
  join: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999 },
  joinText: { fontFamily: fontFamily.bold },
  flex: { flex: 1 },
});
