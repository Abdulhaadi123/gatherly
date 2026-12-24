import Ionicons from '@expo/vector-icons/Ionicons';
import { Alert, I18nManager, Pressable, StyleSheet, View } from 'react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ChoiceSheet } from '@/components/ui/ChoiceSheet';
import { useFriends } from '@/features/friends/queries';
import { pickPhoto } from '@/features/media/pick-photo';
import { flattenPages } from '@/lib/paging';
import { say, sayError } from '@/lib/say';
import { useTheme } from '@/theme/theme';
import { openEvent } from './EventCard';
import { PhotoStrip } from './PhotoWall';
import { type EventCard, useAddPhoto, useEventPhotos, useEvents, useInvite } from './queries';

const MAX_INVITES = 10;

/** "Ask someone to come": pick friends and send them this event. */
export function Invite({ eventId }: { eventId: string }) {
  const { t } = useTranslation();
  const invite = useInvite(eventId);
  const friends = useFriends();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const options = flattenPages(friends.data).map((c) => ({
    id: c.user.id,
    label: c.user.displayName,
  }));

  return (
    <>
      <View style={styles.invite}>
        <Button
          icon="person-add-outline"
          label={t('events.invite.action')}
          loading={invite.isPending}
          onPress={() =>
            options.length > 0
              ? setOpen(true)
              : Alert.alert(t('plans.create.noFriendsTitle'), t('plans.create.noFriendsBody'))
          }
        />
        <AppText variant="caption" color="textSecondary" align="center">
          {t('events.invite.hint')}
        </AppText>
      </View>
      <ChoiceSheet
        visible={open}
        title={t('events.invite.action')}
        options={options}
        selected={picked}
        max={MAX_INVITES}
        onChange={setPicked}
        onClose={() => {
          setOpen(false);
          if (picked.length === 0) return;
          invite.mutate(picked, {
            onSuccess: () => {
              setPicked([]);
              say(t('events.invite.sent'));
            },
            onError: sayError,
          });
        }}
      />
    </>
  );
}

/** The pictures of this event, with a slot to add one for the people who were there. */
export function Wall({ eventId, canAdd }: { eventId: string; canAdd: boolean }) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  const wall = useEventPhotos(eventId);
  const add = useAddPhoto();
  const photos = flattenPages(wall.data);

  async function choose() {
    try {
      const picture = await pickPhoto([1, 1]);
      if (picture) await add.mutateAsync({ eventId, picture });
    } catch (e) {
      sayError(e);
    }
  }

  return (
    <Card elevated style={styles.section}>
      <View>
        <AppText variant="label" color="primary">
          {t('events.photos.label')}
        </AppText>
        <AppText variant="heading">{t('events.photos.title')}</AppText>
        <AppText color="textSecondary">{t('events.photos.about')}</AppText>
      </View>
      {photos.length > 0 || canAdd ? (
        <PhotoStrip
          photos={photos}
          onEnd={() => wall.hasNextPage && void wall.fetchNextPage()}
          onAdd={canAdd && !add.isPending ? () => void choose() : undefined}
        />
      ) : wall.isSuccess ? (
        <View style={[styles.empty, { borderColor: colors.border, borderRadius: radius.lg }]}>
          <Ionicons name="images-outline" size={28} color={colors.text} />
          <AppText variant="bodyStrong" align="center">
            {t('events.photos.emptyTitle')}
          </AppText>
          <AppText color="textSecondary" align="center">
            {t('events.photos.emptyBody')}
          </AppText>
        </View>
      ) : null}
    </Card>
  );
}

/** The host's earlier events with their pictures, so a newcomer can see what they are like. */
export function MoreFromHost({ hostId, skip }: { hostId: string; skip: string }) {
  const { t } = useTranslation();
  const past = useEvents({ hostId, when: 'past' });
  const events = flattenPages(past.data)
    .filter((e) => e.id !== skip)
    .slice(0, 3);
  if (events.length === 0) return null;

  return (
    <View style={styles.section}>
      <View>
        <AppText variant="title">{t('events.moreFromHost')}</AppText>
        <AppText variant="caption" color="textSecondary">
          {t('events.moreFromHostHint')}
        </AppText>
      </View>
      {events.map((event) => (
        <PastEvent key={event.id} event={event} />
      ))}
    </View>
  );
}

function PastEvent({ event }: { event: EventCard }) {
  const { colors } = useTheme();
  const { i18n } = useTranslation();
  const wall = useEventPhotos(event.id);
  const photos = flattenPages(wall.data);

  return (
    <View style={styles.section}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={event.title}
        onPress={() => openEvent(event.id)}
        style={styles.past}
      >
        <View style={styles.flex}>
          <AppText variant="bodyStrong" numberOfLines={1}>
            {event.title}
          </AppText>
          <AppText variant="caption" color="textSecondary">
            {new Date(event.startsAt).toLocaleDateString(i18n.language, {
              weekday: 'short',
              day: 'numeric',
              month: 'short',
            })}
          </AppText>
        </View>
        <Ionicons
          name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'}
          size={20}
          color={colors.textSecondary}
        />
      </Pressable>
      {photos.length > 0 ? <PhotoStrip photos={photos} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  flex: { flex: 1 },
  past: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  invite: { gap: 8 },
  empty: { alignItems: 'center', gap: 6, borderWidth: 1.5, borderStyle: 'dashed', padding: 20 },
});
