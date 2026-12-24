import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { VerifiedTick } from '@/components/ui/VerifiedTick';
import { useTheme } from '@/theme/theme';
import { mediaSource } from '@/lib/media';
import {
  openEvent,
  ShareEventButton,
  useEventDates,
  usePriceLabel,
  useSkillName,
} from './EventCard';
import type { EventCard as Event } from './queries';
import { useHost } from './use-host';

/** A tall picture with the facts under it, for the sideways row and the two-column grids. */
export function EventPoster({ event, width }: { event: Event; width: number }) {
  const host = useHost(event);
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  const dates = useEventDates();
  const price = usePriceLabel()(event);
  const skillName = useSkillName();
  const ended = event.status === 'ENDED';
  const line = `${dates.soon(event.startsAt, event.endsAt)}, ${dates.clock(event.startsAt)} · ${event.area}`;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${event.title}. ${line}. ${price}`}
      onPress={() => openEvent(event.id)}
      style={{ width, gap: 4 }}
    >
      <View>
        <Image
          source={mediaSource(event.coverUrl)}
          style={{
            width,
            height: width,
            borderRadius: radius.lg,
            backgroundColor: colors.surfaceMuted,
          }}
          contentFit="cover"
          recyclingKey={event.id}
        />
        <ShareEventButton title={event.title} />
      </View>
      <View style={styles.title}>
        <AppText variant="heading" numberOfLines={ended ? 2 : 1} style={styles.flex}>
          {event.title}
        </AppText>
        {ended ? null : (
          <AppText variant="bodyStrong" color="primary">
            {price}
          </AppText>
        )}
      </View>
      {host ? (
        <View style={styles.host}>
          <Avatar uri={host.photoUrl} name={host.displayName} size={20} />
          <AppText variant="caption" color="primary" numberOfLines={1} style={styles.name}>
            {host.displayName}
          </AppText>
          {host.isPhotoVerified ? <VerifiedTick size={14} brand /> : null}
        </View>
      ) : null}
      <AppText variant="caption" color="textSecondary" numberOfLines={ended ? 2 : 1}>
        {line}
      </AppText>
      {!ended && event.skill ? (
        <View style={[styles.skill, { backgroundColor: colors.tilePeach }]}>
          <AppText variant="caption" numberOfLines={1}>
            {skillName(event.skill)}
          </AppText>
        </View>
      ) : null}
      {event.rating ? (
        <View style={styles.host}>
          <Ionicons name="star" size={14} color={colors.accentStar} />
          <AppText variant="caption" color="textSecondary">
            <AppText variant="bodyStrong">{event.rating.average.toFixed(1)}</AppText>
            {` · ${t('events.reviews', { count: event.rating.count })}`}
          </AppText>
        </View>
      ) : null}
      {ended && event.quote ? (
        <AppText variant="caption" numberOfLines={3} style={styles.quote}>
          {`“${event.quote}”`}
        </AppText>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  title: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 4 },
  host: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { flexShrink: 1 },
  skill: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    marginTop: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  quote: { fontStyle: 'italic' },
  flex: { flex: 1 },
});
