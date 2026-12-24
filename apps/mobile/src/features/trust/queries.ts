import { unwrap } from '@gatherly/api-client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { PublicProfile } from '@/features/friends/queries';
import { drawAgain } from '@/features/media/draw-again';
import { sendToStorage } from '@/features/media/upload';
import { api, request } from '@/lib/api';
import { publicApi } from '@/lib/public-api';
import { useQuery } from '@/lib/query';

const FACE_CHECK = ['face-check'] as const;

/** Our server needs a few seconds; until then the screen asks again. */
const CHECKING_MS = 1500;
/** More detail does not help to compare faces. */
const FACE_PICTURE = { compress: 0.8, longest: 1080 };

/** Where my photo verification stands. Asked again each time the screen opens: a person may decide it. */
export const useFaceCheck = () =>
  useQuery({
    queryKey: FACE_CHECK,
    queryFn: () => request(() => api.GET('/v1/me/face-check')),
    staleTime: 0,
    refetchInterval: ({ state }) => (state.data?.status === 'checking' ? CHECKING_MS : false),
  });

/** What to do in front of the camera, new every time, and where the pictures go. */
export const startFaceCheck = () => request(() => api.POST('/v1/me/face-check/start'));
type FaceCheck = Awaited<ReturnType<typeof startFaceCheck>>;
type Taken = { uri: string; width: number; height: number };

/** Uploads the pictures to private storage and has them compared with my main photo. */
export function useSendFaceCheck() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ check, pictures }: { check: FaceCheck; pictures: Taken[] }) => {
      await Promise.all(
        check.uploads.map(async (ticket, at) => {
          const taken = pictures[at];
          if (!taken) throw new Error('A picture is missing.');
          await sendToStorage(ticket, await drawAgain(taken, FACE_PICTURE), 'image/jpeg');
        }),
      );
      return request(() => api.POST('/v1/me/face-check', { body: { id: check.id } }));
    },
    onSuccess: (state) => queryClient.setQueryData(FACE_CHECK, state),
  });
}

/** Gives or changes my score of somebody; their profile shows the new average at once. */
export function useRateMember(userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (score: number) =>
      request(() =>
        api.PUT('/v1/users/{userId}/trust-score', {
          params: { path: { userId } },
          body: { score },
        }),
      ),
    onSuccess: (trust) =>
      queryClient.setQueryData<PublicProfile>(['user', userId], (old) =>
        old ? { ...old, trust } : old,
      ),
  });
}

/** Sent without being signed in: a suspended account proves who it is with its password. */
export async function submitAppeal(input: { email: string; password: string; message: string }) {
  unwrap(await publicApi.POST('/v1/auth/appeals', { body: input }));
}
