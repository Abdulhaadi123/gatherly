import { useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { PersonRow } from '@/features/friends/components';
import {
  type ConnectionItem,
  useFriends,
  useIncomingRequests,
  useRemoveConnection,
  useRespond,
  useSentRequests,
} from '@/features/friends/queries';
import { flattenPages } from '@/lib/paging';
import { useTheme } from '@/theme/theme';

type Tab = 'friends' | 'requests' | 'sent';

/** Friends, requests waiting for me, and requests I sent. */
export default function ConnectionsScreen({ initialTab = 'friends' }: { initialTab?: Tab }) {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>(initialTab);

  const friends = useFriends();
  const incoming = useIncomingRequests();
  const sent = useSentRequests();
  const respond = useRespond();
  const remove = useRemoveConnection();

  const query = tab === 'friends' ? friends : tab === 'requests' ? incoming : sent;
  const items = flattenPages(query.data);

  const actions = (item: ConnectionItem) => {
    if (tab === 'requests') {
      return (
        <View style={styles.actions}>
          <Button
            label={t('friends.accept')}
            onPress={() => respond.mutate({ id: item.id, action: 'accept' })}
          />
          <Button
            label={t('friends.decline')}
            variant="secondary"
            onPress={() => respond.mutate({ id: item.id, action: 'decline' })}
          />
        </View>
      );
    }
    const label = tab === 'sent' ? t('friends.cancel') : t('friends.remove');
    return <Button label={label} variant="secondary" onPress={() => remove.mutate(item.id)} />;
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <ScreenHeader title={t('connections.title')} />
      <View style={[styles.tabs, { paddingHorizontal: layout.screenPadding }]}>
        {(['friends', 'requests', 'sent'] as const).map((key) => (
          <Chip
            key={key}
            label={t(`connections.tabs.${key}`)}
            selected={tab === key}
            onPress={() => setTab(key)}
          />
        ))}
      </View>
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{
          paddingHorizontal: layout.screenPadding,
          paddingBottom: insets.bottom + 24,
        }}
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching && !query.isFetchingNextPage}
            onRefresh={() => void query.refetch()}
            tintColor={colors.primary}
          />
        }
        onEndReached={() =>
          query.hasNextPage && !query.isFetchingNextPage && void query.fetchNextPage()
        }
        onEndReachedThreshold={0.4}
        renderItem={({ item }) => <PersonRow user={item.user}>{actions(item)}</PersonRow>}
        ListFooterComponent={
          query.isFetchingNextPage ? (
            <ActivityIndicator color={colors.primary} style={{ margin: 16 }} />
          ) : undefined
        }
        ListEmptyComponent={
          query.isPending ? (
            <ActivityIndicator color={colors.primary} style={{ margin: 32 }} />
          ) : (
            <AppText color="textSecondary" align="center" style={{ marginTop: 48 }}>
              {t(`connections.empty.${tab}`)}
            </AppText>
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  tabs: { flexDirection: 'row', gap: 8, paddingBottom: 8 },
  actions: { flexDirection: 'row', gap: 8 },
});
