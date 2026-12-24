import Ionicons from '@expo/vector-icons/Ionicons';
import { type Href, router } from 'expo-router';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { errorKey } from '@/features/auth/errors';
import { useMe } from '@/features/profile/queries';
import { cityName } from '@/lib/city';
import { flattenPages } from '@/lib/paging';
import { useTheme } from '@/theme/theme';
import { ListingTile } from './ListingTile';
import { useListings } from './queries';
import { RiskNote } from './RiskNote';

const GAP = 14;

/** The Thrift tab of Discover: sell something, my own items, and what people here are selling. */
export function CityThrift() {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const list = useListings();
  const city = useMe().data?.city;
  const tile = Math.floor((width - layout.screenPadding * 2 - GAP) / 2);

  return (
    <FlatList
      data={flattenPages(list.data)}
      keyExtractor={(item) => item.id}
      numColumns={2}
      columnWrapperStyle={{ gap: GAP }}
      contentContainerStyle={{
        gap: GAP,
        paddingTop: 10,
        paddingHorizontal: layout.screenPadding,
        paddingBottom: layout.tabBarHeight + layout.meetButtonLift + insets.bottom + 90,
      }}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={list.isRefetching && !list.isFetchingNextPage}
          onRefresh={() => void list.refetch()}
          tintColor={colors.primary}
        />
      }
      onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && void list.fetchNextPage()}
      onEndReachedThreshold={0.5}
      ListHeaderComponent={
        <View style={styles.head}>
          <View style={styles.buttons}>
            <Button
              compact
              icon="pricetag-outline"
              label={t('thrift.sell')}
              onPress={() => router.push('/thrift/sell' as Href)}
            />
            <Button
              compact
              variant="secondary"
              label={t('thrift.mine')}
              onPress={() => router.push('/thrift/mine' as Href)}
            />
          </View>
          <RiskNote />
        </View>
      }
      renderItem={({ item }) => <ListingTile listing={item} width={tile} />}
      ListFooterComponent={
        list.isFetchingNextPage ? (
          <ActivityIndicator color={colors.primary} style={styles.spinner} />
        ) : undefined
      }
      ListEmptyComponent={
        list.isPending ? (
          <ActivityIndicator color={colors.primary} style={styles.spinner} />
        ) : list.isError ? (
          <View style={styles.empty}>
            <AppText color="textSecondary" align="center">
              {t(errorKey(list.error))}
            </AppText>
            <Button label={t('common.retry')} onPress={() => void list.refetch()} />
          </View>
        ) : (
          <View style={styles.empty}>
            <Ionicons name="shirt-outline" size={38} color={colors.textSecondary} />
            <AppText variant="heading" align="center">
              {t('thrift.empty.title', { city: city ? cityName(city) : '' })}
            </AppText>
            <AppText color="textSecondary" align="center">
              {t('thrift.empty.body')}
            </AppText>
          </View>
        )
      }
    />
  );
}

const styles = StyleSheet.create({
  head: { gap: 14, paddingBottom: 6 },
  buttons: { flexDirection: 'row', gap: 10 },
  spinner: { margin: 32 },
  empty: { alignItems: 'center', gap: 10, paddingTop: 40, paddingHorizontal: 24 },
});
