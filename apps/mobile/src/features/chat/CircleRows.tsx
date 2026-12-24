import { Image } from 'expo-image';
import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { openCircle } from '@/features/circles/components';
import { useMyCircles } from '@/features/circles/queries';
import { mediaSource } from '@/lib/media';
import { flattenPages } from '@/lib/paging';
import { useTheme } from '@/theme/theme';
import { ChatListRow } from './ChatListRow';
import { ChatsEmpty } from './ChatsEmpty';
import { useChats } from './queries';

const FACE = 66;

/**
 * The Circles tab: my circles as faces to flick through, then as a list. The Lounge opens its chat,
 * the others their page.
 */
export function CircleRows() {
  const { colors, layout, radius } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const list = useMyCircles();
  const chats = useChats('circles');
  const lounges = flattenPages(chats.data);
  const { refetch } = chats;
  const circles = flattenPages(list.data).filter(
    (c) => c.status === 'APPROVED' && c.myStatus !== 'none' && c.myStatus !== 'requested',
  );

  // A Lounge sends no signal for every message, so its line is read again whenever it is shown.
  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );

  return (
    <FlatList
      data={circles.filter((c) => !lounges.some((lounge) => lounge.refId === c.id))}
      keyExtractor={(circle) => circle.id}
      contentContainerStyle={{
        paddingHorizontal: layout.screenPadding,
        paddingBottom: layout.tabBarHeight + layout.meetButtonLift + insets.bottom + 24,
      }}
      refreshControl={
        <RefreshControl
          refreshing={list.isRefetching && !list.isFetchingNextPage}
          onRefresh={() => {
            void list.refetch();
            void refetch();
          }}
          tintColor={colors.primary}
        />
      }
      onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && void list.fetchNextPage()}
      onEndReachedThreshold={0.4}
      ListHeaderComponent={
        circles.length > 0 ? (
          <View style={styles.header}>
            <AppText variant="heading" accessibilityRole="header">
              {t('chat.yourCircles')}
            </AppText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={styles.faces}>
                {circles.map((circle) => (
                  <Pressable
                    key={circle.id}
                    accessibilityRole="button"
                    accessibilityLabel={circle.name}
                    onPress={() => openCircle(circle.id)}
                    style={styles.face}
                  >
                    <View style={[styles.ring, { borderColor: colors.border }]}>
                      <Image
                        source={mediaSource(circle.coverUrl)}
                        style={[styles.round, { backgroundColor: colors.surfaceMuted }]}
                        contentFit="cover"
                      />
                    </View>
                    <AppText variant="caption" numberOfLines={1}>
                      {circle.name}
                    </AppText>
                  </Pressable>
                ))}
              </View>
            </ScrollView>
            <View>
              {lounges.map((lounge) => (
                <ChatListRow key={lounge.refId} chat={lounge} />
              ))}
            </View>
          </View>
        ) : undefined
      }
      renderItem={({ item }) => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={item.name}
          onPress={() => openCircle(item.id)}
          style={styles.row}
        >
          <Image
            source={mediaSource(item.coverUrl)}
            style={[
              styles.cover,
              { borderRadius: radius.md, backgroundColor: colors.surfaceMuted },
            ]}
            contentFit="cover"
            recyclingKey={item.id}
          />
          <AppText variant="bodyStrong" numberOfLines={2} style={styles.flex}>
            {item.name}
          </AppText>
        </Pressable>
      )}
      ListEmptyComponent={
        circles.length === 0 ? <ChatsEmpty tab="circles" query={list} /> : undefined
      }
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { gap: 10, paddingTop: 4 },
  faces: { flexDirection: 'row', gap: 14 },
  face: { width: FACE + 4, alignItems: 'center', gap: 6 },
  ring: { padding: 3, borderWidth: 1, borderRadius: FACE / 2 },
  round: { width: FACE - 8, height: FACE - 8, borderRadius: FACE / 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 8 },
  cover: { width: 56, height: 56 },
});
