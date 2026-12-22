import { type ReactElement } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { errorKey } from '@/features/auth/errors';
import { flattenPages } from '@/lib/paging';
import { useTheme } from '@/theme/theme';

/** What the list needs to know. A cursor-paged query is one; several merged can be one too. */
export interface PagedSource<T> {
  data: { pages: { items: T[] }[] } | undefined;
  error: unknown;
  isPending: boolean;
  isError: boolean;
  isRefetching: boolean;
  isFetchingNextPage: boolean;
  hasNextPage: boolean;
  refetch: () => unknown;
  fetchNextPage: () => unknown;
}

interface PagedListProps<T> {
  query: PagedSource<T>;
  keyOf: (item: T) => string;
  render: (item: T) => ReactElement;
  /** Shown when the list loaded and is empty. */
  emptyText: string;
}

/**
 * A full-screen list over a cursor-paged query: loads more near the end, pulls to refresh, and
 * covers the loading, failed and empty states the same way everywhere.
 */
export function PagedList<T>({ query, keyOf, render, emptyText }: PagedListProps<T>) {
  const { colors, layout } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  return (
    <FlatList
      data={flattenPages(query.data)}
      keyExtractor={keyOf}
      contentContainerStyle={{
        gap: 12,
        paddingHorizontal: layout.screenPadding,
        paddingTop: 4,
        paddingBottom: insets.bottom + 24,
      }}
      keyboardShouldPersistTaps="handled"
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
      renderItem={({ item }) => render(item)}
      ListFooterComponent={
        query.isFetchingNextPage ? (
          <ActivityIndicator color={colors.primary} style={styles.spinner} />
        ) : undefined
      }
      ListEmptyComponent={
        query.isPending ? (
          <ActivityIndicator color={colors.primary} style={styles.spinner} />
        ) : query.isError ? (
          <View style={styles.message}>
            <AppText color="textSecondary" align="center">
              {t(errorKey(query.error))}
            </AppText>
            <Button label={t('common.retry')} onPress={() => void query.refetch()} />
          </View>
        ) : (
          <AppText color="textSecondary" align="center" style={styles.empty}>
            {emptyText}
          </AppText>
        )
      }
    />
  );
}

const styles = StyleSheet.create({
  spinner: { margin: 28 },
  message: { alignItems: 'center', gap: 12, paddingTop: 36 },
  empty: { marginTop: 48, paddingHorizontal: 24 },
});
