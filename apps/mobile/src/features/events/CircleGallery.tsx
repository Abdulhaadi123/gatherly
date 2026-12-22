import { Alert, StyleSheet, View } from 'react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { ChoiceSheet } from '@/components/ui/ChoiceSheet';
import { errorKey } from '@/features/auth/errors';
import { pickPhoto } from '@/features/profile/pick-photo';
import { flattenPages } from '@/lib/paging';
import { PhotoStrip } from './PhotoWall';
import { useAddPhoto, useCirclePhotos, useEvents } from './queries';

/** Pictures from the circle's past events, and a way for people who were there to add theirs. */
export function CircleGallery({ circleId }: { circleId: string }) {
  const { t } = useTranslation();
  const gallery = useCirclePhotos(circleId);
  const attended = flattenPages(useEvents({ circleId, when: 'past', going: true }).data);
  const add = useAddPhoto();
  const [choosing, setChoosing] = useState(false);
  // Members-only circles keep their pictures to themselves.
  if (gallery.isError) return null;
  const photos = flattenPages(gallery.data);

  async function addTo(eventId: string) {
    try {
      const picture = await pickPhoto([1, 1]);
      if (picture)
        add.mutate({ eventId, picture }, { onError: (e) => Alert.alert(t(errorKey(e))) });
    } catch (e) {
      Alert.alert(t(errorKey(e)));
    }
  }

  return (
    <View style={styles.section}>
      <AppText variant="heading">{t('events.photos.title')}</AppText>
      {photos.length === 0 ? (
        <AppText color="textSecondary">{t('events.photos.none')}</AppText>
      ) : (
        <PhotoStrip
          photos={photos}
          onEnd={() => gallery.hasNextPage && void gallery.fetchNextPage()}
        />
      )}
      <Button
        variant="secondary"
        label={t('events.photos.submit')}
        loading={add.isPending}
        onPress={() =>
          attended.length > 0 ? setChoosing(true) : Alert.alert(t('events.photos.attendFirst'))
        }
      />
      <ChoiceSheet
        visible={choosing}
        title={t('events.photos.whichEvent')}
        options={attended.map((e) => ({ id: e.id, label: e.title }))}
        selected={[]}
        onChange={([eventId]) => eventId && void addTo(eventId)}
        onClose={() => setChoosing(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
});
