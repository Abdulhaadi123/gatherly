import { unwrap } from '@gatherly/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { PublicProfile } from '@/features/friends/queries';
import { type Picture, uploadPicture } from '@/features/media/upload';
import { api, request } from '@/lib/api';
import { publicApi } from '@/lib/public-api';

const FACE_CHECK = ['face-check'] as const;

/** Where my photo verification stands. Asked again each time the screen opens: a person decides it. */
export const useFaceCheck = () =>
  useQuery({
    queryKey: FACE_CHECK,
    queryFn: () => request(() => api.GET('/v1/me/face-check')),
    staleTime: 0,
  });

/** Uploads the selfie to private storage and sends it for review. */
export function useSendSelfie() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (selfie: Picture) => {
      const key = await uploadPicture(selfie, (body) =>
        request(() => api.POST('/v1/me/face-check/upload-url', { body })),
      );
      return request(() => api.POST('/v1/me/face-check', { body: { key } }));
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
