import Ionicons from '@expo/vector-icons/Ionicons';
import { type Href, router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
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
import { ActionSheet } from '@/components/ui/ActionSheet';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { ZoomableImage } from '@/components/ui/ZoomableImage';
import { useStatusBarShade } from '@/components/ui/StatusBarShade';
import { errorKey } from '@/features/auth/errors';
import { useOpenChat } from '@/features/chat/queries';
import { ReportSheet } from '@/features/reports/ReportSheet';
import { SaveButton } from '@/features/saved/SaveButton';
import { cityName } from '@/lib/city';
import { rupees } from '@/lib/money';
import { useTheme } from '@/theme/theme';
import { GuestActions, HostActions, HostTools } from './EventActions';
import { useEventDates, useSkillName } from './EventCard';
import { EventClips } from './EventClips';
import { Invite, MoreFromHost, Wall } from './EventExtras';
import { EventReviews } from './EventReviews';
import { closesIn } from './logic';
import { type EventDetail as Event, reportEvent, useEvent } from './queries';
import { useHost } from './use-host';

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
  const host = useHost(event);
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const statusBar = useStatusBarShade((width) => width / 1.22);
  const skillName = useSkillName();
  const dates = useEventDates();
  const openChat = useOpenChat();
  const [sheet, setSheet] = useState<'rules' | 'options' | null>(null);
  const [reporting, setReporting] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const hosts = event.myStatus === 'host' || event.myStatus === 'cohost';
  const ended = event.status === 'ENDED';
  const wasThere = hosts || event.myStatus === 'confirmed' || event.myStatus === 'attended';
  const canAdd = wasThere && event.started && event.status !== 'CANCELLED';
  const left = closesIn(event.registrationClosesAt);
  const long = event.description.length > 220 || event.description.split('\n').length > 6;
  const pad = { paddingHorizontal: layout.screenPadding };

  const day = (iso: string, options: Intl.DateTimeFormatOptions) =>
    new Date(iso).toLocaleDateString(i18n.language, options);
  const oneDay = new Date(event.startsAt).toDateString() === new Date(event.endsAt).toDateString();
  const city = cityName(event.city);
  const range = oneDay
    ? `${dates.clock(event.startsAt)} - ${dates.clock(event.endsAt)}`
    : `${day(event.startsAt, { day: 'numeric', month: 'short' })}, ${dates.clock(event.startsAt)} - ${day(event.endsAt, { day: 'numeric', month: 'short' })}, ${dates.clock(event.endsAt)}`;
  const share = () => void Share.share({ message: t('events.share', { title: event.title }) });
  const venueNote = event.venue ?? t('events.venueHidden');

  const fact = (label: string, main: string, lines: string[]) => (
    <View style={[styles.when, { backgroundColor: colors.surface, borderRadius: radius.lg }]}>
      <AppText variant="label" color="textSecondary">
        {label}
      </AppText>
      <AppText variant="heading">{main}</AppText>
      {lines.map((line) => (
        <AppText key={line} variant="caption" color="textSecondary">
          {line}
        </AppText>
      ))}
    </View>
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <ScrollView
        // A payment being checked or a refund decided changes this page from outside.
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.primary}
          />
        }
        contentContainerStyle={styles.scroll}
        {...statusBar.scrollProps}
      >
        <View>
          <ZoomableImage uri={event.coverUrl} aspectRatio={1.22} rounded={false} />
          <View
            pointerEvents="none"
            style={[
              styles.fade,
              {
                experimental_backgroundImage: `linear-gradient(to bottom, ${colors.background}00, ${colors.background})`,
              },
            ]}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
            onPress={() => router.back()}
            style={[styles.overlay, { top: insets.top + 8, start: 14 }]}
          >
            <Ionicons
              name={I18nManager.isRTL ? 'arrow-forward' : 'arrow-back'}
              size={22}
              color="#FFFFFF"
            />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('users.more')}
            onPress={() => setSheet('options')}
            style={[styles.overlay, { top: insets.top + 8, end: 14 }]}
          >
            <Ionicons name="ellipsis-horizontal" size={22} color="#FFFFFF" />
          </Pressable>
        </View>

        <View style={[styles.content, pad]}>
          {event.status === 'CANCELLED' ? (
            <Notice tone="error" message={t('events.status.CANCELLED')} />
          ) : null}
          <View style={styles.tagRow}>
            <View style={[styles.tag, { backgroundColor: colors.surfaceMuted }]}>
              <Ionicons name="calendar-outline" size={14} color={colors.primary} />
              <AppText variant="caption">{t('events.title')}</AppText>
            </View>
            {event.audience === 'EVERYONE' ? null : (
              <View style={[styles.tag, { backgroundColor: colors.primarySoft }]}>
                <AppText variant="caption" color="primary">
                  {t(`events.audience.${event.audience}`)}
                </AppText>
              </View>
            )}
            <View style={styles.flex} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('events.shareAction')}
              hitSlop={10}
              onPress={share}
            >
              <Ionicons name="paper-plane-outline" size={22} color={colors.text} />
            </Pressable>
          </View>
          <AppText variant="display">{event.title}</AppText>
          {event.rating ? (
            <View style={styles.line}>
              <Ionicons name="star" size={20} color={colors.accentStar} />
              <AppText color="textSecondary">
                <AppText variant="heading">{event.rating.average.toFixed(1)}</AppText>
                {` · ${t('events.reviews', { count: event.rating.count })}`}
              </AppText>
            </View>
          ) : null}

          {host ? (
            <Pressable
              accessibilityRole={host.id ? 'button' : 'text'}
              accessibilityLabel={host.displayName}
              disabled={!host.id}
              onPress={() =>
                host.id && router.push({ pathname: '/users/[id]', params: { id: host.id } })
              }
              style={styles.host}
            >
              <Avatar uri={host.photoUrl} name={host.displayName} size={52} />
              <View style={styles.flex}>
                <View style={styles.line}>
                  <AppText variant="heading" numberOfLines={1} style={styles.shrink}>
                    {host.displayName}
                  </AppText>
                  {host.isPhotoVerified ? (
                    <Ionicons name="shield-checkmark" size={18} color={colors.success} />
                  ) : null}
                </View>
                <AppText variant="caption" color="textSecondary">
                  {[
                    t(host.isPhotoVerified ? 'events.verifiedHost' : 'events.eventHost'),
                    event.hostRating.count > 0
                      ? `${event.hostRating.average?.toFixed(1)} ★ (${event.hostRating.count})`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </AppText>
              </View>
            </Pressable>
          ) : null}
          {event.coHosts.length > 0 ? (
            <AppText variant="caption" color="textSecondary">
              {`${t('events.coHosts')}: ${event.coHosts.map((c) => c.displayName).join(', ')}`}
            </AppText>
          ) : null}

          <View style={styles.facts}>
            {fact(
              t('events.whenTitle'),
              day(event.startsAt, { weekday: 'short', day: 'numeric', month: 'short' }),
              [range, ended ? t('events.over') : dates.soon(event.startsAt, event.endsAt)],
            )}
            {fact(t('events.whereTitle'), event.area, [
              ...(city === event.area ? [] : [city]),
              venueNote,
            ])}
          </View>

          <AppText variant="title">{t('events.about')}</AppText>
          {event.skill ? (
            <View style={styles.line}>
              <Ionicons name="school-outline" size={16} color={colors.textSecondary} />
              <AppText>{skillName(event.skill)}</AppText>
            </View>
          ) : null}
          {event.description ? (
            <AppText numberOfLines={long && !expanded ? 6 : undefined}>{event.description}</AppText>
          ) : null}
          {long ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setExpanded((on) => !on)}
              hitSlop={8}
            >
              <AppText variant="bodyStrong" color="primary">
                {t(expanded ? 'events.readLess' : 'events.readMore')}
              </AppText>
            </Pressable>
          ) : null}
          {event.circle ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push(`/circles/${event.circle!.id}` as Href)}
              style={styles.line}
            >
              <Ionicons name="people-outline" size={16} color={colors.primary} />
              <AppText variant="bodyStrong">
                {t('events.postedIn', { name: event.circle.name })}
              </AppText>
            </Pressable>
          ) : null}
          {event.status === 'CANCELLED' ? null : (
            <View style={styles.line}>
              <Ionicons
                name="time-outline"
                size={16}
                color={left ? colors.textSecondary : colors.danger}
              />
              <AppText variant="caption" color={left ? 'textSecondary' : 'danger'}>
                {left
                  ? t(`events.closesIn.${left.unit}`, { count: left.count })
                  : t('events.deadlinePassed')}
              </AppText>
            </View>
          )}
          <Button
            variant="secondary"
            icon="shield-checkmark-outline"
            label={t('events.rules.link')}
            onPress={() => setSheet('rules')}
          />

          {event.host && !ended ? <MoreFromHost hostId={event.host.id} skip={event.id} /> : null}

          {/* Once the place is known it is in the card above; until then, say why it is not. */}
          {event.venue ? null : <Info>{t('events.venueHidden')}</Info>}

          {event.ticketTypes.map((ticket) => (
            <View
              key={ticket.id}
              style={[
                styles.ticket,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={styles.line}>
                <Ionicons name="ticket-outline" size={18} color={colors.primary} />
                <AppText variant="bodyStrong" style={styles.flex}>
                  {ticket.name}
                </AppText>
                <View style={[styles.price, { backgroundColor: colors.primary }]}>
                  <AppText variant="bodyStrong" color="textOnPrimary">
                    {rupees(ticket.priceMinor)}
                  </AppText>
                </View>
              </View>
              {event.requiresApproval ? (
                <>
                  <View style={[styles.approval, { borderColor: colors.text }]}>
                    <AppText variant="caption">{`•  ${t('events.approvalNeeded')}`}</AppText>
                  </View>
                  <AppText color="textSecondary">{t('events.payOnceApproved')}</AppText>
                </>
              ) : null}
            </View>
          ))}

          {ended ? <Info title={t('events.over')}>{t('events.overBody')}</Info> : null}
          {ended ? <EventReviews event={event} /> : null}
          {ended && wasThere ? (
            <Button
              icon="sparkles-outline"
              variant="tonal"
              label={t('compliments.give')}
              onPress={() => router.push(`/events/${event.id}/compliments` as Href)}
            />
          ) : null}
          {event.started ? <EventClips eventId={event.id} canAdd={canAdd} /> : null}
          {event.started ? <Wall eventId={event.id} canAdd={canAdd} /> : null}

          {wasThere ? (
            <Button
              icon="chatbubbles-outline"
              variant="tonal"
              label={t('chat.eventChat')}
              loading={openChat.isPending}
              onPress={() => openChat.mutate({ kind: 'event', refId: event.id })}
            />
          ) : null}
          {event.status === 'PUBLISHED' ? <Invite eventId={event.id} /> : null}
          <View style={styles.save}>
            <SaveButton kind="event" targetId={event.id} labelled />
            {ended ? (
              <Pressable
                accessibilityRole="button"
                onPress={share}
                style={[
                  styles.share,
                  {
                    minHeight: layout.minTouchTarget,
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Ionicons name="share-outline" size={16} color={colors.text} />
                <AppText variant="bodyStrong">{t('posts.share')}</AppText>
              </Pressable>
            ) : null}
          </View>
          {event.myStatus === 'host' ? <HostTools event={event} /> : null}
        </View>
      </ScrollView>
      {statusBar.shade}

      {/* When it is over there is nothing left to answer; a host still has the guest list. */}
      {hosts || !ended ? (
        <View
          style={[
            styles.footer,
            pad,
            {
              paddingBottom: insets.bottom + 10,
              borderTopColor: colors.border,
              backgroundColor: colors.background,
            },
          ]}
        >
          {hosts ? <HostActions event={event} /> : <GuestActions event={event} />}
        </View>
      ) : null}

      <BottomSheet
        visible={sheet === 'rules'}
        title={t('events.rules.link')}
        onClose={() => setSheet(null)}
      >
        <AppText color="textSecondary">{t('events.rules.intro')}</AppText>
        {(
          [
            ['checkmark-circle-outline', 'respect'],
            ['checkmark-circle-outline', 'activity'],
            ['ban-outline', 'safety'],
          ] as const
        ).map(([icon, key]) => (
          <View key={key} style={[styles.rule, { backgroundColor: colors.surfaceMuted }]}>
            <Ionicons
              name={icon}
              size={20}
              color={key === 'safety' ? colors.danger : colors.primary}
            />
            <AppText style={styles.flex}>{t(`events.rules.${key}`)}</AppText>
          </View>
        ))}
      </BottomSheet>
      {sheet === 'options' ? (
        <ActionSheet
          title={t('events.options')}
          onClose={() => setSheet(null)}
          actions={[
            event.myStatus !== 'host' && {
              icon: 'flag-outline',
              label: t('events.report'),
              onPress: () => {
                setSheet(null);
                setReporting(true);
              },
            },
            event.myStatus === 'host' && {
              icon: 'people-outline',
              label: t('events.guests'),
              onPress: () => {
                setSheet(null);
                router.push(`/events/${event.id}/guests` as Href);
              },
            },
          ]}
        />
      ) : null}
      <ReportSheet
        visible={reporting}
        onClose={() => setReporting(false)}
        send={(reason) => reportEvent(event.id, reason)}
      />
    </View>
  );
}

/** A short explanation in the app's colour. */
function Info({ title, children }: { title?: string; children: string }) {
  const { colors } = useTheme();
  return (
    <View
      style={[styles.note, { backgroundColor: colors.primarySoft, borderColor: colors.primary }]}
    >
      <Ionicons name="information-circle-outline" size={20} color={colors.primary} />
      <View style={styles.flex}>
        {title ? <AppText variant="bodyStrong">{title}</AppText> : null}
        <AppText>{children}</AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  scroll: { paddingBottom: 24 },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 60 },
  overlay: {
    position: 'absolute',
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  content: { gap: 14, paddingTop: 4 },
  tagRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  host: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  facts: { flexDirection: 'row', alignItems: 'stretch', gap: 10 },
  when: { flex: 1, padding: 14, gap: 6 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  note: {
    flexDirection: 'row',
    gap: 10,
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
  },
  shrink: { flexShrink: 1 },
  save: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  share: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderRadius: 999,
  },
  price: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999 },
  approval: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  footer: { gap: 8, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
  rule: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 14, padding: 14 },
  ticket: { gap: 8, borderWidth: 1, borderRadius: 16, padding: 14 },
});
