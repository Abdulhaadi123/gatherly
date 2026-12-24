import { type QueryClient, useMutation, useQueryClient } from '@tanstack/react-query';
import { type AudioPass } from '@/features/voice/audio';
import { voice } from '@/features/voice/session';
import { api, request } from '@/lib/api';
import { useQuery } from '@/lib/query';

const one = (callId: string) => ({ params: { path: { callId } } });
const fetchCall = (callId: string) => request(() => api.GET('/v1/calls/{callId}', one(callId)));
export type Call = Awaited<ReturnType<typeof fetchCall>>;

const callKey = (callId: string) => ['calls', 'one', callId] as const;
/** The pass is a secret: it stays in memory and never becomes part of an address. */
const passKey = (callId: string) => ['calls', 'pass', callId] as const;

export const passFor = (client: QueryClient, callId: string): AudioPass =>
  client.getQueryData<AudioPass>(passKey(callId)) ?? null;

export const readCall = (client: QueryClient, callId: string) =>
  client.fetchQuery({ queryKey: callKey(callId), queryFn: () => fetchCall(callId), staleTime: 0 });

export const refreshCall = (client: QueryClient, callId: string) =>
  client.invalidateQueries({ queryKey: callKey(callId) });

/** Live events say when something changed; asking now and then covers a line that dropped. */
export const useCall = (callId: string) =>
  useQuery({
    queryKey: callKey(callId),
    queryFn: () => fetchCall(callId),
    refetchInterval: ({ state: { data } }) => {
      if (data?.status === 'RINGING') return 4000;
      return data?.status === 'ACTIVE' ? 20_000 : false;
    },
  });

/** Starting and answering both put me in the call; a voice room lets go of the microphone first. */
function useEnter(call: (id: string) => Promise<{ call: Call; audio: AudioPass }>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      if (voice.get()) await voice.leave();
      return call(id);
    },
    onSuccess: ({ call, audio }) => {
      client.setQueryData(passKey(call.id), audio);
      client.setQueryData(callKey(call.id), call);
    },
  });
}

export const usePlaceCall = () =>
  useEnter((chatId) =>
    request(() => api.POST('/v1/chats/{chatId}/call', { params: { path: { chatId } } })),
  );
export const useAnswerCall = () =>
  useEnter((callId) => request(() => api.POST('/v1/calls/{callId}/answer', one(callId))));

/** Tried again on a bad line: until it arrives, the other phone thinks I am still there. */
export const useEndCall = () =>
  useMutation({
    mutationFn: (callId: string) => request(() => api.POST('/v1/calls/{callId}/end', one(callId))),
    retry: 5,
  });
