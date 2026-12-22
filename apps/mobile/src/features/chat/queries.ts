import { ApiError } from '@gatherly/api-client';
import {
  type InfiniteData,
  type QueryClient,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { type Href, router } from 'expo-router';
import { Alert } from 'react-native';
import { useTranslation } from 'react-i18next';
import { errorKey } from '@/features/auth/errors';
import type { ReportReason } from '@/features/friends/queries';
import {
  normalizeImageType,
  type PickedFile,
  sendToStorage,
  type UploadTicket,
} from '@/features/profile/upload';
import { api, request } from '@/lib/api';
import { pagedQuery } from '@/lib/paging';
import { type ChatTab, mergeNewestFirst, newClientId, type Reaction } from './logic';

const PAGE = 30;
type Picture = PickedFile & { sizeBytes: number };

const fetchChats = (tab: ChatTab, cursor?: string) =>
  request(() => api.GET('/v1/chats', { params: { query: { tab, cursor, limit: PAGE } } }));
export type ChatRow = Awaited<ReturnType<typeof fetchChats>>['items'][number];

const fetchChat = (chatId: string) =>
  request(() => api.GET('/v1/chats/{chatId}', { params: { path: { chatId } } }));
export type ChatDetail = Awaited<ReturnType<typeof fetchChat>>;

const fetchMessages = (chatId: string, query: { before?: string; after?: string }) =>
  request(() =>
    api.GET('/v1/chats/{chatId}/messages', {
      params: { path: { chatId }, query: { ...query, limit: PAGE } },
    }),
  );
type MessagePage = Awaited<ReturnType<typeof fetchMessages>>;
export type Message = MessagePage['items'][number];

export const useChats = (tab: ChatTab) =>
  useInfiniteQuery(pagedQuery(['chats', 'list', tab], (cursor) => fetchChats(tab, cursor)));

export const useUnreadChats = () =>
  useQuery({
    queryKey: ['chats', 'unread'],
    queryFn: () => request(() => api.GET('/v1/chats/unread-count')),
    // The socket signals changes; this only covers a missed one.
    refetchInterval: 60_000,
  });

export const useChat = (chatId: string) =>
  useQuery({ queryKey: ['chats', 'detail', chatId], queryFn: () => fetchChat(chatId) });

export const messagesKey = (chatId: string) => ['chats', 'messages', chatId] as const;

/** Newest first; older pages load as the person scrolls up. */
export const useMessages = (chatId: string) =>
  useInfiniteQuery({
    queryKey: messagesKey(chatId),
    queryFn: ({ pageParam }) => fetchMessages(chatId, { before: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.hasMore ? last.items.at(-1)?.id : undefined),
    // New messages arrive through the socket, not by refetching every page.
    staleTime: Infinity,
  });

type Messages = InfiniteData<MessagePage, string | undefined>;

/** Puts messages into the cache: new ones at the front, changed ones in place. */
function place(client: QueryClient, chatId: string, incoming: Message[]) {
  client.setQueryData<Messages>(messagesKey(chatId), (data) => {
    if (!data?.pages[0]) return data;
    const byId = new Map(incoming.map((m) => [m.id, m]));
    const known = new Set(data.pages.flatMap((p) => p.items.map((m) => m.id)));
    const fresh = incoming.filter((m) => !known.has(m.id));
    const pages = data.pages.map((page) => ({
      ...page,
      items: page.items.map((m) => byId.get(m.id) ?? m),
    }));
    pages[0] = { ...pages[0]!, items: mergeNewestFirst(fresh, pages[0]!.items) };
    return { ...data, pages };
  });
}

/** Reads what arrived since the newest message on screen. */
export function useCatchUp(chatId: string) {
  const client = useQueryClient();
  return async () => {
    const newest = client.getQueryData<Messages>(messagesKey(chatId))?.pages[0]?.items[0]?.id;
    if (!newest) return void client.invalidateQueries({ queryKey: messagesKey(chatId) });
    const page = await fetchMessages(chatId, { after: newest });
    // Too far behind to patch: start again from the newest.
    if (page.hasMore) return void client.resetQueries({ queryKey: messagesKey(chatId) });
    place(client, chatId, page.items);
  };
}

/** Reads one message again (a reaction, a vote or a removal). */
export function useRefreshMessage(chatId: string) {
  const client = useQueryClient();
  return async (messageId: string) => {
    const message = await request(() =>
      api.GET('/v1/chats/{chatId}/messages/{messageId}', {
        params: { path: { chatId, messageId } },
      }),
    );
    place(client, chatId, [message]);
  };
}

type MediaType = 'image/jpeg' | 'image/png' | 'image/webp' | 'audio/mp4';

async function uploadMedia(contentType: MediaType, file: PickedFile, sizeBytes: number) {
  const ticket: UploadTicket & { key: string } = await request(() =>
    api.POST('/v1/chats/media-upload-url', { body: { contentType, sizeBytes } }),
  );
  await sendToStorage(ticket, file, contentType);
  return ticket.key;
}

export type Outgoing =
  | { kind: 'TEXT'; body: string; replyToId?: string }
  | { kind: 'IMAGE'; picture: Picture; replyToId?: string }
  | { kind: 'VOICE'; recording: Picture; durationMs: number; clientId: string }
  | { kind: 'POLL'; body: string; options: string[]; allowMultiple: boolean };

export function useSendMessage(chatId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (out: Outgoing) => {
      const path = { params: { path: { chatId } } };
      // The same id is sent again if the request is retried, so it is never posted twice.
      const clientId = out.kind === 'VOICE' ? out.clientId : newClientId();
      if (out.kind === 'TEXT')
        return request(() =>
          api.POST('/v1/chats/{chatId}/messages', {
            ...path,
            body: { kind: 'TEXT', body: out.body, replyToId: out.replyToId, clientId },
          }),
        );
      if (out.kind === 'POLL')
        return request(() =>
          api.POST('/v1/chats/{chatId}/messages', {
            ...path,
            body: {
              kind: 'POLL',
              body: out.body,
              poll: { options: out.options, allowMultiple: out.allowMultiple },
              clientId,
            },
          }),
        );
      if (out.kind === 'IMAGE') {
        const contentType = normalizeImageType(out.picture.mimeType, out.picture.uri);
        if (!contentType)
          throw new ApiError(400, 'unsupported_image', 'Use a JPEG, PNG or WebP picture.');
        const mediaKey = await uploadMedia(contentType, out.picture, out.picture.sizeBytes);
        return request(() =>
          api.POST('/v1/chats/{chatId}/messages', {
            ...path,
            body: { kind: 'IMAGE', body: '', mediaKey, replyToId: out.replyToId, clientId },
          }),
        );
      }
      const mediaKey = await uploadMedia('audio/mp4', out.recording, out.recording.sizeBytes);
      return request(() =>
        api.POST('/v1/chats/{chatId}/messages', {
          ...path,
          body: { kind: 'VOICE', body: '', mediaKey, durationMs: out.durationMs, clientId },
        }),
      );
    },
    onSuccess: (message) => {
      place(client, chatId, [message]);
      void client.invalidateQueries({ queryKey: ['chats', 'list'] });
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
    onSuccess: (message) => place(client, chatId, [message]),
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
    onSuccess: (message) => place(client, chatId, [message]),
  });
}

export function useDeleteMessage(chatId: string) {
  const refresh = useRefreshMessage(chatId);
  return useMutation({
    mutationFn: (messageId: string) =>
      request(() =>
        api.DELETE('/v1/chats/{chatId}/messages/{messageId}', {
          params: { path: { chatId, messageId } },
        }),
      ),
    onSuccess: (_result, messageId) => refresh(messageId),
  });
}

export const reportMessage = (chatId: string, messageId: string, reason: ReportReason) =>
  request(() =>
    api.POST('/v1/chats/{chatId}/messages/{messageId}/report', {
      params: { path: { chatId, messageId } },
      body: { reason },
    }),
  );

export function useMarkRead(chatId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (messageId: string) =>
      request(() =>
        api.PUT('/v1/chats/{chatId}/read', { params: { path: { chatId } }, body: { messageId } }),
      ),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['chats', 'unread'] });
      void client.invalidateQueries({ queryKey: ['chats', 'list'] });
    },
  });
}

/** Opens (or creates) a chat and goes to it. */
export function useOpenChat() {
  const { t } = useTranslation();
  return useMutation({
    mutationFn: (v: { kind: 'direct' | 'circle' | 'event' | 'plan'; refId: string }) =>
      request(() => api.POST('/v1/chats/open', { body: v })),
    onSuccess: ({ conversationId }) => router.push(`/chats/${conversationId}` as Href),
    onError: (e) => Alert.alert(t(errorKey(e))),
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

export const useMute = (chatId: string) =>
  useChatChange((hours: number | null) =>
    request(() =>
      api.PUT('/v1/chats/{chatId}/mute', { params: { path: { chatId } }, body: { hours } }),
    ),
  );
