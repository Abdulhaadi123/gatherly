import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { type Href, router } from 'expo-router';
import { type ReactNode, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  I18nManager,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { errorKey } from '@/features/auth/errors';
import { useOpenChat } from '@/features/chat/queries';
import { ReportSheet } from '@/features/posts/ReportSheet';
import { SaveButton } from '@/features/saved/SaveButton';
import { cityName } from '@/lib/city';
import { useTheme } from '@/theme/theme';
import { mediaSource } from '@/lib/media';
import { useEventTime } from './EventCard';
import { EventExtras } from './EventExtras';
import { rupees } from './logic';
import {
  type EventDetail as Event,
  reportEvent,
  useAnswerCoHost,
  useCancelEvent,
  useEvent,
  useLeaveEvent,
  useRateHost,
  useRegister,
} from './queries';

export function EventDetail({ eventId }: { eventId: string }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const event = useEvent(eventId);
  const root = [styles.root, { backgroundColor: colors.background, paddingTop: insets.top }];

  if (!event.data) {
    return (
      <View style={root}>
        <ScreenHeader title={t('events.title')} />
        {event.isError ? (
          <View style={styles.center}>
            <AppText align="center">{t(errorKey(event.error))}</AppText>
            <Button label={t('common.retry')} onPress={() => void event.refetch()} />
          </View>
        ) : (
          <ActivityIndicator color={colors.primary} style={styles.center} />
        )}
      </View>
    );
  }
  return (
    <Loaded
      event={event.data}
      refreshing={event.isRefetching}
      onRefresh={() => void event.refetch()}
    />
  );
}

function Loaded({
  event,
  refreshing,
  onRefresh,
}: {
  event: Event;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const { colors, layout, radius } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const time = useEventTime();
  const openChat = useOpenChat();
  const [reporting, setReporting] = useState(false);
  const hosts = event.myStatus === 'host' || event.myStatus === 'cohost';

  const fact = (icon: keyof typeof Ionicons.glyphMap, title: string, sub?: string) => (
    <View style={styles.fact}>
      <View style={[styles.factIcon, { backgroundColor: colors.primarySoft }]}>
        <Ionicons name={icon} size={20} color={colors.primary} />
      </View>
      <View style={styles.flex}>
        <AppText variant="bodyStrong">{title}</AppText>
        {sub ? (
          <AppText variant="caption" color="textSecondary">
            {sub}
          </AppText>
        ) : null}
      </View>
    </View>
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader
        title={t('events.title')}
        right={
          <View style={styles.actions}>
            <SaveButton kind="event" targetId={event.id} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('posts.share')}
              hitSlop={8}
              onPress={() =>
                void Share.share({ message: t('events.share', { title: event.title }) })
              }
            >
              <Ionicons name="share-outline" size={22} color={colors.text} />
            </Pressable>
            {event.myStatus !== 'host' ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('posts.report')}
                hitSlop={8}
                onPress={() => setReporting(true)}
              >
                <Ionicons name="flag-outline" size={21} color={colors.text} />
              </Pressable>
            ) : null}
          </View>
        }
      />
      <ScrollView
        // A payment being checked or a refund decided changes this page from outside.
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.primary}
          />
        }
        contentContainerStyle={[
          styles.content,
          { paddingHorizontal: layout.screenPadding, paddingBottom: 24 },
        ]}
      >
        <Image
          source={mediaSource(event.coverUrl)}
          style={[styles.cover, { borderRadius: radius.lg, backgroundColor: colors.surfaceMuted }]}
          contentFit="cover"
        />
        {event.status !== 'PUBLISHED' ? (
          <Notice tone="error" message={t(`events.status.${event.status}`)} />
        ) : null}
        <AppText variant="label" color="primary">
          {t(`events.category.${event.category}`)}
          {event.audience === 'EVERYONE' ? '' : ` · ${t(`events.audience.${event.audience}`)}`}
        </AppText>
        <AppText variant="display">{event.title}</AppText>

        {event.host ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/users/[id]', params: { id: event.host!.id } })}
          >
            <Card style={styles.host}>
              <Avatar uri={event.host.photoUrl} name={event.host.displayName} size={46} />
              <View style={styles.flex}>
                <AppText variant="label" color="textSecondary">
                  {t('events.hostedBy')}
                </AppText>
                <AppText variant="bodyStrong">{event.host.displayName}</AppText>
                {event.hostRating.count > 0 ? (
                  <AppText variant="caption" color="textSecondary">
                    {event.hostRating.average?.toFixed(1)} ★ ({event.hostRating.count})
                  </AppText>
                ) : null}
              </View>
              <Ionicons
                name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'}
                size={20}
                color={colors.textSecondary}
              />
            </Card>
          </Pressable>
        ) : null}

        {fact(
          'calendar-outline',
          time(event.startsAt),
          `${t('events.until')} ${time(event.endsAt)}`,
        )}
        {fact(
          'location-outline',
          event.venue ?? event.area,
          event.venue ? `${event.area} · ${cityName(event.city)}` : t('events.venueHidden'),
        )}
        {fact(
          'people-outline',
          t('events.going', { count: event.attendeeCount }),
          event.capacity ? t('events.places', { count: event.capacity }) : t('events.noLimit'),
        )}
        {event.coHosts.length > 0
          ? fact(
              'star-outline',
              t('events.coHosts'),
              event.coHosts.map((c) => c.displayName).join(', '),
            )
          : null}

        <AppText variant="heading">{t('events.about')}</AppText>
        <AppText>{event.description}</AppText>
        {event.circle ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push(`/circles/${event.circle!.id}` as Href)}
          >
            <AppText variant="bodyStrong" color="primary">
              {t('events.postedIn', { name: event.circle.name })}
            </AppText>
          </Pressable>
        ) : null}
        <AppText variant="caption" color="textSecondary">
          {t('events.closes', { time: time(event.registrationClosesAt) })}
        </AppText>
        {hosts || event.myStatus === 'confirmed' || event.myStatus === 'attended' ? (
          <Button
            icon="chatbubbles-outline"
            variant="tonal"
            label={t('chat.eventChat')}
            loading={openChat.isPending}
            onPress={() => openChat.mutate({ kind: 'event', refId: event.id })}
          />
        ) : null}
        <EventExtras event={event} />
        {event.myStatus === 'host' ? <HostTools event={event} /> : null}
      </ScrollView>

      <View
        style={[
          styles.footer,
          {
            paddingHorizontal: layout.screenPadding,
            paddingBottom: insets.bottom + 10,
            borderTopColor: colors.border,
          },
        ]}
      >
        {hosts ? <HostActions event={event} /> : <GuestActions event={event} />}
      </View>

      <ReportSheet
        visible={reporting}
        onClose={() => setReporting(false)}
        send={(reason) => reportEvent(event.id, reason)}
      />
    </View>
  );
}

/** The one thing a host does most, kept within reach. */
function HostActions({ event }: { event: Event }) {
  const { t } = useTranslation();

  return (
    <Button
      label={
        event.pendingRequests > 0
          ? t('events.requestsWaiting', { count: event.pendingRequests })
          : t('events.guests')
      }
      onPress={() => router.push(`/events/${event.id}/guests` as Href)}
    />
  );
}

/** Changing or calling off the event: rare, so at the end of the page rather than over it. */
function HostTools({ event }: { event: Event }) {
  const { t } = useTranslation();
  const cancel = useCancelEvent(event.id);
  if (event.status !== 'PUBLISHED') return null;

  return (
    <>
      {!event.started ? (
        <Button
          variant="secondary"
          label={t('events.edit.title')}
          onPress={() => router.push(`/events/${event.id}/edit` as Href)}
        />
      ) : null}
      <Button
        variant="secondary"
        label={t('events.cancelEvent')}
        loading={cancel.isPending}
        onPress={() =>
          Alert.alert(t('events.cancelTitle'), t('events.cancelBody'), [
            { text: t('events.keep'), style: 'cancel' },
            {
              text: t('events.cancelEvent'),
              style: 'destructive',
              onPress: () =>
                cancel.mutate(undefined, { onError: (e) => Alert.alert(t(errorKey(e))) }),
            },
          ])
        }
      />
    </>
  );
}

function GuestActions({ event }: { event: Event }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const register = useRegister(event.id);
  const leave = useLeaveEvent(event.id);
  const coHost = useAnswerCoHost(event.id);
  const rate = useRateHost(event.id);
  const [chosen, setChosen] = useState<string | undefined>(event.ticketTypes[0]?.id);
  const seat = event.myRegistration;
  // A cancelled or refunded seat may be asked for again.
  const status =
    seat && seat.status !== 'cancelled' && seat.status !== 'refunded' ? seat.status : null;
  const fail = (e: Error) => Alert.alert(t(errorKey(e)));
  const leaveButton = (label: string) => (
    <Button
      variant="secondary"
      label={label}
      loading={leave.isPending}
      onPress={() => leave.mutate(undefined, { onError: fail })}
    />
  );
  const note = (text: string): ReactNode => (
    <AppText color="textSecondary" align="center">
      {text}
    </AppText>
  );

  if (event.coHostInvite) {
    return (
      <>
        {note(t('events.coHostAsked'))}
        <Button
          label={t('events.accept')}
          onPress={() => coHost.mutate('accept', { onError: fail })}
        />
        <Button
          variant="secondary"
          label={t('events.decline')}
          onPress={() => coHost.mutate('decline', { onError: fail })}
        />
      </>
    );
  }

  if (event.status === 'ENDED') {
    return status === 'confirmed' || status === 'attended' ? (
      <>
        {note(t('events.rateHost'))}
        <View style={styles.stars}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Pressable
              key={n}
              accessibilityRole="button"
              accessibilityLabel={t('events.stars', { count: n })}
              hitSlop={6}
              onPress={() =>
                rate.mutate(n, {
                  onSuccess: () => Alert.alert(t('events.rated')),
                  onError: fail,
                })
              }
            >
              <Ionicons name="star-outline" size={34} color={colors.primary} />
            </Pressable>
          ))}
        </View>
      </>
    ) : (
      <>{note(t('events.over'))}</>
    );
  }

  const refundable = seat?.payment?.status === 'VERIFIED';
  const refundButton = refundable ? (
    <Button
      variant="secondary"
      label={t('events.askRefund')}
      onPress={() => router.push(`/events/${event.id}/refund` as Href)}
    />
  ) : null;

  if (event.status === 'CANCELLED')
    return (
      <>
        {note(t('events.cancelledNote'))}
        {refundButton}
      </>
    );

  switch (status) {
    case 'confirmed':
    case 'attended':
      return (
        <>
          <Notice message={t('events.youAreGoing')} />
          {refundButton ?? leaveButton(t('events.giveUp'))}
        </>
      );
    case 'requested':
      return (
        <>
          {note(t('events.requestSent'))}
          {leaveButton(t('events.takeBack'))}
        </>
      );
    case 'payment_pending':
      return seat?.payment?.status === 'SUBMITTED' ? (
        <>{note(t('events.checking'))}</>
      ) : (
        <>
          {seat?.payment?.status === 'FAILED' ? (
            <Notice tone="error" message={t('events.receiptRejected')} />
          ) : null}
          <Button
            label={t('events.pay', { price: rupees(seat?.priceMinor ?? 0) })}
            onPress={() => router.push(`/events/${event.id}/pay` as Href)}
          />
          {leaveButton(t('events.giveUp'))}
        </>
      );
    case 'declined':
      return <>{note(t('events.declined'))}</>;
    default:
      break;
  }

  if (!event.registrationOpen) return <>{note(t('events.closed'))}</>;
  const full = event.capacity !== null && event.attendeeCount >= event.capacity;

  return (
    <>
      {event.ticketTypes.map((type) => (
        <Pressable
          key={type.id}
          accessibilityRole="radio"
          accessibilityState={{ checked: chosen === type.id }}
          onPress={() => setChosen(type.id)}
          style={[
            styles.ticket,
            { borderColor: chosen === type.id ? colors.primary : colors.border },
          ]}
        >
          <AppText variant="bodyStrong" style={styles.flex}>
            {type.name}
          </AppText>
          {type.left !== null ? (
            <AppText variant="caption" color="textSecondary">
              {t('events.left', { count: type.left })}
            </AppText>
          ) : null}
          <AppText variant="bodyStrong" color="primary">
            {rupees(type.priceMinor)}
          </AppText>
        </Pressable>
      ))}
      <Button
        label={t(
          full
            ? 'events.full'
            : event.isPaid
              ? 'events.requestTicket'
              : event.requiresApproval
                ? 'events.askToJoin'
                : 'events.rsvp',
        )}
        disabled={full}
        loading={register.isPending}
        onPress={() => register.mutate(event.isPaid ? chosen : undefined, { onError: fail })}
      />
    </>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  content: { gap: 12 },
  cover: { width: '100%', height: 200 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  host: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  factIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: { gap: 8, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
  stars: { flexDirection: 'row', justifyContent: 'center', gap: 12 },
  ticket: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1.5,
    borderRadius: 14,
    paddingHorizontal: 14,
    minHeight: 48,
  },
});
