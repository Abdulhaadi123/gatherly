import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { type Href, router } from 'expo-router';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { type EventClip, useAddClip, useEventClips } from '@/features/posts/clips';
import { AuthorAvatar } from '@/features/posts/parts';
import { pickVideo } from '@/features/media/pick-video';
import { mediaSource } from '@/lib/media';
import { flattenPages } from '@/lib/paging';
import { sayError } from '@/lib/say';
import { useTheme } from '@/theme/theme';

/** Short videos from the event in a row; the people who were there can add theirs. */
export function EventClips({ eventId, canAdd }: { eventId: string; canAdd: boolean }) {
  const { colors, radius } = useTheme();
  const { t } = useTranslation();
  const list = useEventClips(eventId);
  const add = useAddClip(eventId);
  const clips = flattenPages(list.data);
  if (clips.length === 0 && !canAdd) return null;

  async function choose() {
    try {
      const video = await pickVideo();
      if (video) await add.mutateAsync(video);
    } catch (e) {
      sayError(e);
    }
  }

  return (
    <Card elevated style={styles.card}>
      <View style={styles.head}>
        <AppText variant="label" color="primary">
          {t('events.clips.label')}
        </AppText>
        <AppText variant="heading">{t('events.clips.title')}</AppText>
      </View>
      <FlatList
        horizontal
        data={clips}
        keyExtractor={(clip) => clip.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        onEndReached={() => {
          if (list.hasNextPage && !list.isFetchingNextPage) void list.fetchNextPage();
        }}
        onEndReachedThreshold={0.5}
        renderItem={({ item }) => <Tile clip={item} />}
        ListHeaderComponent={
          canAdd ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('events.clips.add')}
              accessibilityState={{ busy: add.isPending }}
              disabled={add.isPending}
              onPress={() => void choose()}
              style={[
                styles.tile,
                styles.add,
                { borderRadius: radius.lg, borderColor: colors.border },
              ]}
            >
              {add.isPending ? (
                <ActivityIndicator color={colors.primary} />
              ) : (
                <>
                  <Ionicons name="videocam-outline" size={28} color={colors.primary} />
                  <AppText variant="caption" color="primary" align="center">
                    {t('events.clips.add')}
                  </AppText>
                </>
              )}
            </Pressable>
          ) : undefined
        }
      />
    </Card>
  );
}

function Tile({ clip }: { clip: EventClip }) {
  const { radius } = useTheme();
  const { t } = useTranslation();
  const name = clip.author?.displayName ?? t('posts.anonymousAuthor');
  const poster = clip.imageUrls[0];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t('posts.playVideo')}. ${name}`}
      onPress={() =>
        router.push(`/posts/${clip.id}/clip${clip.canRemove ? '?removable=1' : ''}` as Href)
      }
      style={[styles.tile, styles.clip, { borderRadius: radius.lg }]}
    >
      {poster ? (
        <Image
          source={mediaSource(poster)}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          recyclingKey={clip.id}
        />
      ) : (
        <Ionicons name="play" size={30} color="#FFFFFF" style={styles.play} />
      )}
      <View style={styles.by}>
        <AuthorAvatar author={clip.author} size={22} />
        <AppText variant="caption" numberOfLines={1} style={styles.name}>
          {name}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // The row runs to the card's edges.
  card: { gap: 12, paddingHorizontal: 0 },
  head: { paddingHorizontal: 16 },
  row: { gap: 10, paddingHorizontal: 16 },
  tile: { width: 132, height: 234, overflow: 'hidden' },
  add: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    padding: 10,
    borderWidth: 1.5,
    borderStyle: 'dashed',
  },
  clip: { backgroundColor: '#000000', justifyContent: 'flex-end' },
  play: { position: 'absolute', alignSelf: 'center', top: '42%' },
  by: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 8,
    // White words stay readable on a light clip.
    experimental_backgroundImage: 'linear-gradient(to bottom, rgba(0,0,0,0), rgba(0,0,0,0.6))',
  },
  name: { flex: 1, color: '#FFFFFF' },
});
