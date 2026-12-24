import type { ComponentProps, ReactElement } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { flattenPages } from '@/lib/paging';
import { useTheme } from '@/theme/theme';
import { ListStatus } from './ListStatus';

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
  emptyIcon?: ComponentProps<typeof ListStatus>['emptyIcon'];
  emptyTitle?: string;
  emptyAction?: ComponentProps<typeof ListStatus>['emptyAction'];
  /** Scrolls along above the first item, and stays when there are none. */
  header?: ReactElement;
  /** Space between items: none for rows that draw their own line. */
  gap?: number;
}

/**
 * A full-screen list over a cursor-paged query: loads more near the end, pulls to refresh, and
 * covers the loading, failed and empty states the same way everywhere.
 */
export function PagedList<T>({
  query,
  keyOf,
  render,
  header,
  gap = 12,
  ...empty
}: PagedListProps<T>) {
  const { colors, layout } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <FlatList
      data={flattenPages(query.data)}
      keyExtractor={keyOf}
      contentContainerStyle={{
        gap,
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
      ListHeaderComponent={header}
      ListFooterComponent={
        query.isFetchingNextPage ? (
          <ActivityIndicator color={colors.primary} style={styles.spinner} />
        ) : undefined
      }
      ListEmptyComponent={<ListStatus query={query} {...empty} />}
    />
  );
}

const styles = StyleSheet.create({ spinner: { margin: 28 } });
