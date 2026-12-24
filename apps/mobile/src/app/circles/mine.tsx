import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { ListStatus } from '@/components/ListStatus';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { CircleTile } from '@/features/circles/components';
import { useMyCircles } from '@/features/circles/queries';
import { flattenPages } from '@/lib/paging';
import { useTheme } from '@/theme/theme';

/** Circles I belong to, asked to join, or created (including ones still waiting for review). */
export default function MyCirclesScreen() {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const list = useMyCircles();

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader title={t('circles.yourCircles')} />
      <FlatList
        data={flattenPages(list.data)}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{
          gap: 18,
          paddingHorizontal: layout.screenPadding,
          paddingBottom: insets.bottom + 24,
          paddingTop: 8,
        }}
        refreshControl={
          <RefreshControl
            refreshing={list.isRefetching && !list.isFetchingNextPage}
            onRefresh={() => void list.refetch()}
            tintColor={colors.primary}
          />
        }
        onEndReached={() =>
          list.hasNextPage && !list.isFetchingNextPage && void list.fetchNextPage()
        }
        onEndReachedThreshold={0.5}
        renderItem={({ item }) => <CircleTile circle={item} />}
        ListEmptyComponent={<ListStatus query={list} emptyText={t('circles.noneYet')} />}
      />
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
