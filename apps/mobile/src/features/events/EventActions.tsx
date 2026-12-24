import Ionicons from '@expo/vector-icons/Ionicons';
import { type Href, router } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { rupees } from '@/lib/money';
import { sayError } from '@/lib/say';
import { useTheme } from '@/theme/theme';
import {
  type EventDetail as Event,
  useAnswerCoHost,
  useCancelEvent,
  useLeaveEvent,
  useRegister,
} from './queries';

/** The one thing a host does most, kept within reach. */
export function HostActions({ event }: { event: Event }) {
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
export function HostTools({ event }: { event: Event }) {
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
              onPress: () => cancel.mutate(undefined, { onError: sayError }),
            },
          ])
        }
      />
    </>
  );
}

export function GuestActions({ event }: { event: Event }) {
  const { t } = useTranslation();
  const register = useRegister(event.id);
  const leave = useLeaveEvent(event.id);
  const coHost = useAnswerCoHost(event.id);
  const seat = event.myRegistration;
  // A cancelled or refunded seat may be asked for again.
  const status =
    seat && seat.status !== 'cancelled' && seat.status !== 'refunded' ? seat.status : null;
  const leaveButton = (label: string) => (
    <Button
      variant="secondary"
      label={label}
      loading={leave.isPending}
      onPress={() => leave.mutate(undefined, { onError: sayError })}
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
          onPress={() => coHost.mutate('accept', { onError: sayError })}
        />
        <Button
          variant="secondary"
          label={t('events.decline')}
          onPress={() => coHost.mutate('decline', { onError: sayError })}
        />
      </>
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
          {note(t(event.host ? 'events.requestSent' : 'events.requestSentToApp'))}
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
  return (
    <JoinBar
      event={event}
      busy={register.isPending}
      onJoin={(ticketId) => register.mutate(ticketId, { onError: sayError })}
    />
  );
}

/** Price on one side, the one button on the other, and what joining means underneath. */
function JoinBar({
  event,
  busy,
  onJoin,
}: {
  event: Event;
  busy: boolean;
  onJoin: (ticketId: string | undefined) => void;
}) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [chosen, setChosen] = useState<string | undefined>(event.ticketTypes[0]?.id);
  const [sheet, setSheet] = useState<'tickets' | 'guidelines' | null>(null);
  const ticket = event.ticketTypes.find((type) => type.id === chosen);
  const full = event.capacity !== null && event.attendeeCount >= event.capacity;
  const choice = event.ticketTypes.length > 1;
  const left =
    ticket?.left ?? (event.capacity === null ? null : event.capacity - event.attendeeCount);

  return (
    <>
      <View style={styles.bar}>
        <Pressable
          accessibilityRole={choice ? 'button' : 'text'}
          disabled={!choice}
          onPress={() => setSheet('tickets')}
          style={styles.flex}
        >
          <AppText variant="title">{ticket ? rupees(ticket.priceMinor) : t('events.free')}</AppText>
          <View style={styles.line}>
            <AppText variant="caption" color="textSecondary" numberOfLines={1}>
              {[
                event.requiresApproval
                  ? t(event.host ? 'events.approvalRequired' : 'events.approvalNeeded')
                  : (ticket?.name ?? t('events.freeEntry')),
                left === null ? null : t('events.left', { count: left }),
              ]
                .filter(Boolean)
                .join(' · ')}
            </AppText>
            {choice ? <Ionicons name="chevron-up" size={14} color={colors.textSecondary} /> : null}
          </View>
        </Pressable>
        <Button
          label={t(
            full
              ? 'events.full'
              : event.requiresApproval
                ? 'events.requestTicket'
                : event.isPaid
                  ? 'events.getTicket'
                  : 'events.join',
          )}
          disabled={full}
          loading={busy}
          onPress={() => onJoin(event.isPaid ? chosen : undefined)}
        />
      </View>
      <Pressable accessibilityRole="button" onPress={() => setSheet('guidelines')} hitSlop={6}>
        <AppText variant="caption" color="textSecondary" align="center">
          {t('events.agree')}{' '}
          <AppText variant="caption" color="primary">
            {t('posts.guidelines.link')}
          </AppText>
        </AppText>
      </Pressable>

      <BottomSheet
        visible={sheet === 'tickets'}
        title={t('events.chooseTicket')}
        onClose={() => setSheet(null)}
      >
        {event.ticketTypes.map((type) => (
          <Pressable
            key={type.id}
            accessibilityRole="radio"
            accessibilityState={{ checked: chosen === type.id }}
            onPress={() => {
              setChosen(type.id);
              setSheet(null);
            }}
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
      </BottomSheet>
      <BottomSheet
        visible={sheet === 'guidelines'}
        title={t('posts.guidelines.title')}
        onClose={() => setSheet(null)}
      >
        <AppText>{t('posts.guidelines.body')}</AppText>
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 16 },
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
