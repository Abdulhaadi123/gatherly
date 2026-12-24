import { useState } from 'react';
import { FlatList, RefreshControl } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { flattenPages } from '@/lib/paging';
import { useTheme } from '@/theme/theme';
import { ChatListRow } from './ChatListRow';
import { ChatMenu } from './ChatMenu';
import { ChatsEmpty } from './ChatsEmpty';
import { type ChatRow, useShownChats } from './queries';
import type { ChatTab } from './logic';

/** Chats with people, or of events and plans, the most recently active first. */
export function ChatRows({ tab }: { tab: Exclude<ChatTab, 'circles'> }) {
  const { colors, layout } = useTheme();
  const insets = useSafeAreaInsets();
  const [held, setHeld] = useState<ChatRow | null>(null);
  const list = useShownChats(tab);

  return (
    <>
      <FlatList
        data={flattenPages(list.data)}
        keyExtractor={(row) => `${row.kind}:${row.refId}`}
        contentContainerStyle={{
          paddingHorizontal: layout.screenPadding,
          paddingBottom: layout.tabBarHeight + layout.meetButtonLift + insets.bottom + 24,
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
        onEndReachedThreshold={0.4}
        renderItem={({ item }) => (
          <ChatListRow chat={item} onHold={tab === 'people' ? () => setHeld(item) : undefined} />
        )}
        ListEmptyComponent={<ChatsEmpty tab={tab} query={list} />}
      />
      {held?.conversationId ? (
        <ChatMenu
          key={held.conversationId}
          chat={held}
          chatId={held.conversationId}
          onClose={() => setHeld(null)}
        />
      ) : null}
    </>
  );
}
