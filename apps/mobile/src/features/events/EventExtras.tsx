import { Alert, StyleSheet, View } from 'react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { ChoiceSheet } from '@/components/ui/ChoiceSheet';
import { errorKey } from '@/features/auth/errors';
import { useFriends } from '@/features/friends/queries';
import { pickPhoto } from '@/features/profile/pick-photo';
import { flattenPages } from '@/lib/paging';
import { EventCard } from './EventCard';
import { PhotoStrip } from './PhotoWall';
import { type EventDetail, useAddPhoto, useEventPhotos, useEvents, useInvite } from './queries';

const MAX_INVITES = 10;

/** Below the description: asking friends along, pictures, the host's earlier events and the rules. */
export function EventExtras({ event }: { event: EventDetail }) {
  const { t } = useTranslation();

  return (
    <>
      {event.status === 'PUBLISHED' ? <Invite eventId={event.id} /> : null}
      <Wall event={event} />
      {event.host ? <MoreFromHost hostId={event.host.id} skip={event.id} /> : null}
      <Button
        variant="secondary"
        icon="shield-checkmark-outline"
        label={t('events.rules.link')}
        onPress={() => Alert.alert(t('events.rules.link'), t('events.rules.body'))}
      />
    </>
  );
}

function Invite({ eventId }: { eventId: string }) {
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
      <Button
        variant="tonal"
        icon="person-add-outline"
        label={t('events.invite.action')}
        loading={invite.isPending}
        onPress={() =>
          options.length > 0
            ? setOpen(true)
            : Alert.alert(t('plans.create.noFriendsTitle'), t('plans.create.noFriendsBody'))
        }
      />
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
              Alert.alert(t('events.invite.sent'));
            },
            onError: (e) => Alert.alert(t(errorKey(e))),
          });
        }}
      />
    </>
  );
}

function Wall({ event }: { event: EventDetail }) {
  const { t } = useTranslation();
  const wall = useEventPhotos(event.id);
  const add = useAddPhoto();
  const photos = flattenPages(wall.data);
  const wasThere =
    event.myStatus === 'host' ||
    event.myStatus === 'cohost' ||
    event.myStatus === 'confirmed' ||
    event.myStatus === 'attended';
  const canAdd = wasThere && event.status !== 'CANCELLED' && event.started;
  if (photos.length === 0 && !canAdd) return null;

  async function choose() {
    try {
      const picture = await pickPhoto([1, 1]);
      if (picture)
        add.mutate({ eventId: event.id, picture }, { onError: (e) => Alert.alert(t(errorKey(e))) });
    } catch (e) {
      Alert.alert(t(errorKey(e)));
    }
  }

  return (
    <View style={styles.section}>
      <AppText variant="heading">{t('events.photos.title')}</AppText>
      <PhotoStrip
        photos={photos}
        onEnd={() => wall.hasNextPage && void wall.fetchNextPage()}
        onAdd={canAdd ? () => void choose() : undefined}
      />
    </View>
  );
}

/** The host's earlier events, so a newcomer can see what they are like. */
function MoreFromHost({ hostId, skip }: { hostId: string; skip: string }) {
  const { t } = useTranslation();
  const past = useEvents({ hostId, when: 'past' });
  const events = flattenPages(past.data)
    .filter((e) => e.id !== skip)
    .slice(0, 3);
  if (events.length === 0) return null;

  return (
    <View style={styles.section}>
      <AppText variant="heading">{t('events.moreFromHost')}</AppText>
      {events.map((event) => (
        <EventCard key={event.id} event={event} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
});
