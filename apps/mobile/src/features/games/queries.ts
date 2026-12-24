import type { paths } from '@gatherly/api-client';
import {
  type QueryClient,
  replaceEqualDeep,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { useLive } from '@/features/chat/live';
import { placeMessages, refreshChatLists } from '@/features/chat/queries';
import { api, request } from '@/lib/api';
import { useQuery } from '@/lib/query';
import { sayError } from '@/lib/say';
import { nextLook } from './logic';

const path = (gameId: string) => ({ params: { path: { gameId } } });

const fetchGame = (gameId: string) => request(() => api.GET('/v1/games/{gameId}', path(gameId)));
export type Game = Awaited<ReturnType<typeof fetchGame>>;
export type GameType = Game['type'];
export type GameView = NonNullable<Game['view']>;
export type ViewOf<T extends GameView['game']> = Extract<GameView, { game: T }>;
export type GameMove =
  paths['/v1/games/{gameId}/moves']['post']['requestBody']['content']['application/json']['move'];
export type Clock = 'blitz' | 'rapid';

const gameKey = (gameId: string) => ['games', 'one', gameId] as const;

/** Answers can overtake each other on a slow line: an older board never replaces a newer one. */
const newest = (old: unknown, next: unknown) =>
  old && (old as Game).version > (next as Game).version ? old : replaceEqualDeep(old, next);

/** A game as I may see it. Read again when the server signals a change or a clock runs out. */
export function useGame(gameId: string) {
  const query = useQuery({
    queryKey: gameKey(gameId),
    queryFn: () => fetchGame(gameId),
    structuralSharing: newest,
    refetchInterval: ({ state }) => nextLook(state.data),
  });
  const { refetch } = query;
  const version = query.data?.version ?? -1;
  useLive((event) => {
    if (event.type === 'resync') void refetch();
    if (event.type === 'game' && event.gameId === gameId && event.version > version) void refetch();
  });
  return query;
}

const place = (client: QueryClient, game: Game) =>
  client.setQueryData<Game>(gameKey(game.id), (old) => newest(old, game) as Game);

function useGameCall<V>(gameId: string, call: (variables: V) => Promise<Game>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: call,
    // One after the other, in the order they were made: the lines of a drawing depend on it.
    scope: { id: `game-${gameId}` },
    onSuccess: (game) => place(client, game),
    onError: (e) => {
      sayError(e);
      // The board on screen may be behind.
      void client.invalidateQueries({ queryKey: gameKey(gameId) });
    },
  });
}

export const usePlay = (gameId: string) =>
  useGameCall(gameId, (move: GameMove) =>
    request(() => api.POST('/v1/games/{gameId}/moves', { ...path(gameId), body: { move } })),
  );
export const useJoinGame = (gameId: string) =>
  useGameCall<void>(gameId, () => request(() => api.POST('/v1/games/{gameId}/join', path(gameId))));
export const useStartGame = (gameId: string) =>
  useGameCall<void>(gameId, () =>
    request(() => api.POST('/v1/games/{gameId}/start', path(gameId))),
  );
export const useResign = (gameId: string) =>
  useGameCall<void>(gameId, () =>
    request(() => api.POST('/v1/games/{gameId}/resign', path(gameId))),
  );

/** Takes a challenge back, declines one, or leaves a lobby. */
export function useCancelGame(gameId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => request(() => api.DELETE('/v1/games/{gameId}', path(gameId))),
    onSettled: () => void client.invalidateQueries({ queryKey: gameKey(gameId) }),
    onError: sayError,
  });
}

/** The game this chat is in the middle of, to go straight to it. */
export const fetchCurrentGame = (chatId: string) =>
  request(() => api.GET('/v1/chats/{chatId}/games/current', { params: { path: { chatId } } }));

/** Puts a challenge into a chat; its card appears there right away. */
export function useChallenge(chatId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (v: { type: GameType; clock?: Clock }) =>
      request(() =>
        api.POST('/v1/chats/{chatId}/games', { params: { path: { chatId } }, body: v }),
      ),
    onSuccess: (message) => {
      placeMessages(client, chatId, [message]);
      refreshChatLists(client);
    },
    onError: sayError,
  });
}

export const useLeaderboard = (type: GameType) =>
  useQuery({
    queryKey: ['games', 'leaderboard', type],
    queryFn: () => request(() => api.GET('/v1/games/leaderboard', { params: { query: { type } } })),
  });
