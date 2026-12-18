import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { CircleTile } from '@/features/circles/components';
import { useMyCircles } from '@/features/circles/queries';
import { flattenPages } from '@/lib/paging';
import { useTheme } from '@/theme/theme';

const GAP = 14;

/** Circles I belong to, asked to join, or created (including ones still waiting for review). */
export default function MyCirclesScreen() {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const list = useMyCircles();
  const tileWidth = Math.floor((width - layout.screenPadding * 2 - GAP) / 2);

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader title={t('circles.yourCircles')} />
      <FlatList
        data={flattenPages(list.data)}
        keyExtractor={(item) => item.id}
        numColumns={2}
        columnWrapperStyle={{ gap: GAP, paddingHorizontal: layout.screenPadding }}
        contentContainerStyle={{ gap: 22, paddingBottom: insets.bottom + 24, paddingTop: 8 }}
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
        renderItem={({ item }) => <CircleTile circle={item} width={tileWidth} />}
        ListEmptyComponent={
          list.isPending ? (
            <ActivityIndicator color={colors.primary} style={{ margin: 32 }} />
          ) : (
            <AppText color="textSecondary" align="center" style={{ marginTop: 48 }}>
              {t('circles.noneYet')}
            </AppText>
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
