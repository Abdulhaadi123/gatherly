import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { sayError } from '@/lib/say';
import { useTheme } from '@/theme/theme';
import { mediaSource } from '@/lib/media';
import { type EventPhoto, useRemovePhoto } from './queries';
import { AppModal } from '@/components/ui/AppModal';

interface PhotoStripProps {
  photos: EventPhoto[];
  /** Called near the end of the row, to load more. */
  onEnd?: () => void;
  onAdd?: () => void;
}

/** A row of pictures; tap one to see it whole, with a way to remove it where allowed. */
export function PhotoStrip({ photos, onEnd, onAdd }: PhotoStripProps) {
  const { colors, radius, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const remove = useRemovePhoto();
  const [open, setOpen] = useState<EventPhoto | null>(null);
  const size = layout.minTouchTarget;

  return (
    <>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        onMomentumScrollEnd={onEnd}
      >
        {onAdd ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('events.photos.add')}
            onPress={onAdd}
            style={[
              styles.tile,
              styles.add,
              { borderRadius: radius.md, borderColor: colors.border },
            ]}
          >
            <Ionicons name="add" size={28} color={colors.primary} />
          </Pressable>
        ) : null}
        {photos.map((photo) => (
          <Pressable
            key={photo.id}
            accessibilityRole="imagebutton"
            accessibilityLabel={t('common.openPicture')}
            onPress={() => setOpen(photo)}
          >
            <Image
              source={mediaSource(photo.url)}
              style={[
                styles.tile,
                { borderRadius: radius.md, backgroundColor: colors.surfaceMuted },
              ]}
              contentFit="cover"
              recyclingKey={photo.id}
            />
          </Pressable>
        ))}
      </ScrollView>
      {open ? (
        <AppModal visible animationType="fade" onRequestClose={() => setOpen(null)}>
          <Image source={mediaSource(open.url)} style={styles.full} contentFit="contain" />
          <View style={[styles.bar, { top: insets.top + 8 }]}>
            {open.canRemove ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('events.photos.remove')}
                onPress={() =>
                  remove.mutate(
                    { eventId: open.eventId, photoId: open.id },
                    {
                      onSuccess: () => setOpen(null),
                      onError: sayError,
                    },
                  )
                }
                style={[
                  styles.round,
                  { width: size, height: size, backgroundColor: colors.overlay },
                ]}
              >
                <Ionicons name="trash-outline" size={22} color="#FFFFFF" />
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
              onPress={() => setOpen(null)}
              style={[styles.round, { width: size, height: size, backgroundColor: colors.overlay }]}
            >
              <Ionicons name="close" size={26} color="#FFFFFF" />
            </Pressable>
          </View>
        </AppModal>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  row: { gap: 10 },
  tile: { width: 104, height: 104 },
  add: { borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  full: { flex: 1, backgroundColor: '#000000' },
  bar: { position: 'absolute', end: 16, flexDirection: 'row', gap: 12 },
  round: { borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
});
