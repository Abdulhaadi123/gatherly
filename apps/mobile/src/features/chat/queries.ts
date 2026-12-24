import type { paths } from '@gatherly/api-client';
import {
  type InfiniteData,
  type QueryClient,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { type Href, router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import type { ReportReason } from '@/features/friends/queries';
import { type PickedVideo, uploadVideo } from '@/features/media/pick-video';
import { type Picture, sendToStorage, uploadPicture } from '@/features/media/upload';
import { api, request } from '@/lib/api';
import { Paced } from '@/lib/paced';
import { pagedQuery } from '@/lib/paging';
import { useInfiniteQuery, useQuery } from '@/lib/query';
import { SELDOM_MS } from '@/lib/query-client';
import { sayError } from '@/lib/say';
import type { LiveEvent } from './live';
import {
  asSeenByMe,
  type ChatTab,
  mergeNewestFirst,
  MIN_SEARCH,
  newClientId,
  type Reaction,
} from './logic';

const PAGE = 30;

const fetchChats = (tab: ChatTab, cursor?: string) =>
  request(() => api.GET('/v1/chats', { params: { query: { tab, cursor, limit: PAGE } } }));
export type ChatRow = Awaited<ReturnType<typeof fetchChats>>['items'][number];

const fetchChat = (chatId: string) =>
  request(() => api.GET('/v1/chats/{chatId}', { params: { path: { chatId } } }));
export type ChatDetail = Awaited<ReturnType<typeof fetchChat>>;

const fetchMessages = (
  chatId: string,
  query: { before?: string; until?: string; after?: string },
) =>
  request(() =>
    api.GET('/v1/chats/{chatId}/messages', {
      params: { path: { chatId }, query: { ...query, limit: PAGE } },
    }),
  );
type MessagePage = Awaited<ReturnType<typeof fetchMessages>>;
export type Message = MessagePage['items'][number];

// What the live connection keeps current needs no asking when the app comes back: it says so itself.
export const useChats = (tab: ChatTab) =>
  useInfiniteQuery({
    ...pagedQuery(['chats', 'list', tab], (cursor) => fetchChats(tab, cursor)),
    refetchOnWindowFocus: false,
  });

/** How many chat lists are being looked at. */
let shown = 0;

/**
 * The chats of a tab that is on the screen. Read again whenever it is shown: a Lounge and the chat of
 * a big event do not signal every message.
 */
export function useShownChats(tab: ChatTab) {
  const chats = useChats(tab);
  const { refetch } = chats;
  useFocusEffect(
    useCallback(() => {
      shown += 1;
      void refetch();
      return () => {
        shown -= 1;
      };
    }, [refetch]),
  );
  return chats;
}

const lists = new Paced<QueryClient>((client) => {
  // Behind another tab the list waits: somebody in busy circles would read it all day for nothing.
  const refetchType = shown > 0 ? 'active' : 'none';
  void client.invalidateQueries({ queryKey: ['chats', 'list'], refetchType });
  void client.invalidateQueries({ queryKey: ['chats', 'unread'] });
});
/** Something new in a chat: the lists and the badge are read again, once for a burst of messages. */
export const refreshChatLists = (client: QueryClient) => lists.push(client, 2000);

export const useUnreadChats = () =>
  useQuery({
    queryKey: ['chats', 'unread'],
    queryFn: () => request(() => api.GET('/v1/chats/unread-count')),
    // The socket signals changes; this only covers a missed one.
    refetchInterval: SELDOM_MS,
    refetchOnWindowFocus: false,
  });

export const useChat = (chatId: string) =>
  useQuery({ queryKey: ['chats', 'detail', chatId], queryFn: () => fetchChat(chatId) });

export const messagesKey = (chatId: string) => ['chats', 'messages', chatId] as const;

/** Newest first; older pages load as the person scrolls up. `until`: the chat as it was at a message. */
export const useMessages = (chatId: string, until?: string) =>
  useInfiniteQuery({
    queryKey: until ? ['chats', 'then', chatId, until] : messagesKey(chatId),
    queryFn: ({ pageParam }) =>
      fetchMessages(chatId, pageParam ? { before: pageParam } : until ? { until } : {}),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.hasMore ? last.items.at(-1)?.id : undefined),
    // New messages arrive through the socket, not by refetching every page.
    staleTime: Infinity,
  });

type Messages = InfiniteData<MessagePage, string | undefined>;

/** Changed messages take the place of the ones that are loaded, wherever they are shown. */
function replaceMessages(client: QueryClient, chatId: string, changed: Message[]) {
  const byId = new Map(changed.map((m) => [m.id, m]));
  const replace = (data: Messages | undefined) =>
    data?.pages.some((page) => page.items.some((m) => byId.has(m.id)))
      ? {
          ...data,
          pages: data.pages.map((page) => ({
            ...page,
            items: page.items.map((m) => byId.get(m.id) ?? m),
          })),
        }
      : data;
  client.setQueryData<Messages>(messagesKey(chatId), replace);
  client.setQueriesData<Messages>({ queryKey: ['chats', 'then', chatId] }, replace);
}

/** Puts new messages at the front of the chat; ones that are there already are replaced. */
export function placeMessages(client: QueryClient, chatId: string, incoming: Message[]) {
  replaceMessages(client, chatId, incoming);
  client.setQueryData<Messages>(messagesKey(chatId), (data) => {
    if (!data?.pages[0]) return data;
    const known = new Set(data.pages.flatMap((p) => p.items.map((m) => m.id)));
    const fresh = incoming.filter((m) => !known.has(m.id));
    if (fresh.length === 0) return data;
    const [first, ...rest] = data.pages;
    return {
      ...data,
      pages: [{ ...first!, items: mergeNewestFirst(fresh, first!.items) }, ...rest],
    };
  });
}

/** Takes over what the server says while the chat is open, without asking for it again. */
export function useLiveMessages(chatId: string, myId: string | undefined) {
  const client = useQueryClient();
  return (event: LiveEvent) => {
    if (event.type !== 'message' && event.type !== 'changed') return;
    const known = client
      .getQueryData<Messages>(messagesKey(chatId))
      ?.pages.flatMap((page) => page.items)
      .find((m) => m.id === event.messageId);
    const message = asSeenByMe(event.message, known, myId);
    // A change to something that is not loaded is read when somebody scrolls up to it.
    if (event.type === 'message') placeMessages(client, chatId, [message]);
    else replaceMessages(client, chatId, [message]);
  };
}

/** Reads what arrived since the newest message on screen. */
export function useCatchUp(chatId: string) {
  const client = useQueryClient();
  return async () => {
    // The first page may have been asked for before the server began to tell us of new messages.
    const first = { queryKey: messagesKey(chatId), exact: true };
    if (client.isFetching(first)) await client.refetchQueries(first, { cancelRefetch: false });
    const newest = client.getQueryData<Messages>(messagesKey(chatId))?.pages[0]?.items[0]?.id;
    if (!newest) return void client.invalidateQueries({ queryKey: messagesKey(chatId) });
    const page = await fetchMessages(chatId, { after: newest });
    // Too far behind to patch: start again from the newest.
    if (page.hasMore) return void client.resetQueries({ queryKey: messagesKey(chatId) });
    placeMessages(client, chatId, page.items);
  };
}

/** Messages with these words in them, newest first. */
export const useChatSearch = (chatId: string, words: string) =>
  useInfiniteQuery({
    queryKey: ['chats', 'search', chatId, words],
    queryFn: ({ pageParam }) =>
      request(() =>
        api.GET('/v1/chats/{chatId}/search', {
          params: { path: { chatId }, query: { q: words, before: pageParam } },
        }),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.hasMore ? last.items.at(-1)?.id : undefined),
    enabled: words.length >= MIN_SEARCH,
  });

type MediaBody = NonNullable<
  paths['/v1/chats/media-upload-url']['post']['requestBody']
>['content']['application/json'];
const mediaTicket = (body: MediaBody) =>
  request(() => api.POST('/v1/chats/media-upload-url', { body }));

export type Outgoing =
  | { kind: 'TEXT'; body: string; replyToId?: string }
  | { kind: 'IMAGE'; picture: Picture; replyToId?: string }
  | { kind: 'GIF'; gifUrl: string; replyToId?: string }
  | { kind: 'VIDEO'; video: PickedVideo; replyToId?: string }
  | { kind: 'VOICE'; recording: Picture; durationMs: number; clientId: string }
  | { kind: 'POLL'; body: string; options: string[]; allowMultiple: boolean };

/** Puts the files of a message in storage and says it the way the server wants it. */
async function toRequest(out: Outgoing) {
  switch (out.kind) {
    case 'TEXT':
    case 'GIF':
      return out;
    case 'POLL':
      return {
        kind: out.kind,
        body: out.body,
        poll: { options: out.options, allowMultiple: out.allowMultiple },
      };
    case 'IMAGE':
      return {
        kind: out.kind,
        mediaKey: await uploadPicture(out.picture, mediaTicket),
        replyToId: out.replyToId,
      };
    case 'VIDEO': {
      const { video, replyToId } = out;
      const [mediaKey, posterKey] = await Promise.all([
        uploadVideo(video, mediaTicket),
        video.poster ? uploadPicture(video.poster, mediaTicket) : undefined,
      ]);
      return {
        kind: out.kind,
        mediaKey,
        posterKey,
        // Zero: the phone could not tell.
        durationMs: video.durationMs || undefined,
        replyToId,
      };
    }
    case 'VOICE': {
      const ticket = await mediaTicket({
        contentType: 'audio/mp4',
        sizeBytes: out.recording.sizeBytes,
      });
      await sendToStorage(ticket, out.recording, 'audio/mp4');
      return {
        kind: out.kind,
        mediaKey: ticket.key,
        durationMs: out.durationMs,
        clientId: out.clientId,
      };
    }
  }
}

export function useSendMessage(chatId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (out: Outgoing) => {
      const body = await toRequest(out);
      return request(() =>
        api.POST('/v1/chats/{chatId}/messages', {
          params: { path: { chatId } },
          // The same id is sent again if the request is retried, so it is never posted twice.
          body: { clientId: newClientId(), body: '', ...body },
        }),
      );
    },
    onSuccess: (message) => {
      placeMessages(client, chatId, [message]);
      refreshChatLists(client);
    },
  });
}

export function useReact(chatId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (v: { messageId: string; emoji: Reaction; on: boolean }) =>
      request(() =>
        api.PUT('/v1/chats/{chatId}/messages/{messageId}/reactions', {
          params: { path: { chatId, messageId: v.messageId } },
          body: { emoji: v.emoji, on: v.on },
        }),
      ),
    onSuccess: (message) => replaceMessages(client, chatId, [message]),
    onError: sayError,
  });
}

export function useVoteInChat(chatId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (v: { messageId: string; optionIds: string[] }) =>
      request(() =>
        api.PUT('/v1/chats/{chatId}/messages/{messageId}/vote', {
          params: { path: { chatId, messageId: v.messageId } },
          body: { optionIds: v.optionIds },
        }),
      ),
    onSuccess: (message) => replaceMessages(client, chatId, [message]),
    onError: sayError,
  });
}

export function useDeleteMessage(chatId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (messageId: string) => {
      const params = { params: { path: { chatId, messageId } } };
      await request(() => api.DELETE('/v1/chats/{chatId}/messages/{messageId}', params));
      return request(() => api.GET('/v1/chats/{chatId}/messages/{messageId}', params));
    },
    onSuccess: (message) => replaceMessages(client, chatId, [message]),
    onError: sayError,
  });
}

export const reportMessage = (chatId: string, messageId: string, reason: ReportReason) =>
  request(() =>
    api.POST('/v1/chats/{chatId}/messages/{messageId}/report', {
      params: { path: { chatId, messageId } },
      body: { reason },
    }),
  );

/** Tells the server how far I have read: at once, then at most every `everyMs`, and on leaving. */
export function useReading(chatId: string, newest: string | undefined, everyMs: number | null) {
  const client = useQueryClient();
  const { mutate } = useMutation({
    mutationFn: (messageId: string) =>
      request(() =>
        api.PUT('/v1/chats/{chatId}/read', { params: { path: { chatId } }, body: { messageId } }),
      ),
    onSuccess: () => refreshChatLists(client),
  });
  const [reading] = useState(() => new Paced<string>((messageId) => mutate(messageId)));
  useEffect(() => {
    if (newest && everyMs !== null) reading.push(newest, everyMs);
  }, [reading, newest, everyMs]);
  useEffect(() => () => reading.flush(), [reading]);
}

/** Opens (or creates) a chat and goes to it. */
export function useOpenChat() {
  return useMutation({
    mutationFn: (v: { kind: 'direct' | 'event' | 'plan' | 'circle'; refId: string }) =>
      request(() => api.POST('/v1/chats/open', { body: v })),
    onSuccess: ({ conversationId }) => router.push(`/chats/${conversationId}` as Href),
    onError: sayError,
  });
}

export const useChatMembers = (chatId: string) =>
  useQuery({
    queryKey: ['chats', 'members', chatId],
    queryFn: () =>
      request(() => api.GET('/v1/chats/{chatId}/members', { params: { path: { chatId } } })),
  });

/** Changes to a chat or its people: everything about chats is read again. */
function useChatChange<V, R>(call: (variables: V) => Promise<R>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: call,
    onSuccess: () => void client.invalidateQueries({ queryKey: ['chats'] }),
  });
}

export const useCreateGroup = () =>
  useChatChange((v: { title: string; memberIds: string[] }) =>
    request(() => api.POST('/v1/chats/groups', { body: v })),
  );

export const useRenameGroup = (chatId: string) =>
  useChatChange((title: string) =>
    request(() =>
      api.PATCH('/v1/chats/{chatId}', { params: { path: { chatId } }, body: { title } }),
    ),
  );

export const useAddMembers = (chatId: string) =>
  useChatChange((userIds: string[]) =>
    request(() =>
      api.POST('/v1/chats/{chatId}/members', {
        params: { path: { chatId } },
        body: { userIds },
      }),
    ),
  );

export const useRemoveMember = (chatId: string) =>
  useChatChange((userId: string) =>
    request(() =>
      api.DELETE('/v1/chats/{chatId}/members/{userId}', {
        params: { path: { chatId, userId } },
      }),
    ),
  );

/** Empties a chat for me and takes it off my list; the others keep theirs. */
export const useClearChat = (chatId: string) =>
  useChatChange(() =>
    request(() => api.DELETE('/v1/chats/{chatId}', { params: { path: { chatId } } })),
  );

export const useMute = (chatId: string) =>
  useChatChange((hours: number | null) =>
    request(() =>
      api.PUT('/v1/chats/{chatId}/mute', { params: { path: { chatId } }, body: { hours } }),
    ),
  );
