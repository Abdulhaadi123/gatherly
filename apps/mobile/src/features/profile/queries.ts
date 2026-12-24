import { type paths, unwrap } from '@gatherly/api-client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { i18n } from '@/i18n';
import { api, request } from '@/lib/api';
import { publicApi } from '@/lib/public-api';
import { useQuery } from '@/lib/query';
import { session } from '@/lib/session';
import { type Picture, uploadPicture } from '@/features/media/upload';

// ── Types derived from the API contract (no hand-written copies to drift) ────────────
export const fetchMe = () => request(() => api.GET('/v1/me'));
export type Me = Awaited<ReturnType<typeof fetchMe>>;
export type Settings = Awaited<ReturnType<typeof fetchSettings>>;
const fetchSettings = () => request(() => api.GET('/v1/me/settings'));

const lang = () => (i18n.language === 'ar' ? ('ar' as const) : ('en' as const));

/** What the sign-in gate needs to know about the person. Kept in step with every fresh copy of the profile. */
function syncSession(me: Me): Me {
  session.updateUser({
    id: me.id,
    displayName: me.displayName,
    email: me.email,
    status: me.status,
    emailVerified: me.emailVerified,
    onboardingCompleted: me.onboardingCompleted,
    language: me.language,
  });
  return me;
}

// ── My profile ───────────────────────────────────────────────────────────────────────
export function useMe(options: { pollSeconds?: number; enabled?: boolean } = {}) {
  return useQuery({
    queryKey: ['me'],
    // The gate reads the status from here, so approval is noticed as soon as the profile reloads.
    queryFn: async () => syncSession(await fetchMe()),
    staleTime: 30_000,
    refetchInterval: options.pollSeconds ? options.pollSeconds * 1000 : false,
    enabled: options.enabled ?? true,
  });
}

/** My main photo, for the small round pictures of me. */
export function useMyPhoto(): string | undefined {
  const photos = useMe().data?.photos;
  return (photos?.find((p) => p.isMain) ?? photos?.[0])?.url;
}

/** Mutations return the fresh profile, so the cache is replaced directly: no extra round trip. */
function useMeMutation<V>(call: (variables: V) => Promise<Me>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: call,
    // Every mutation returns the fresh profile; the gate must see it too (e.g. "sent for review" moves the person on).
    onSuccess: (me) => queryClient.setQueryData(['me'], syncSession(me)),
  });
}

/** Name, birthday and gender are set during sign-up; the server refuses to change them later. */
export type ProfileUpdate = NonNullable<
  paths['/v1/me']['patch']['requestBody']
>['content']['application/json'];
export const useUpdateMe = () =>
  useMeMutation((body: ProfileUpdate) => request(() => api.PATCH('/v1/me', { body })));
/** "Finish onboarding": sends the profile for review. The server checks birthday, gender, city and photo again. */
export const useCompleteOnboarding = () =>
  useMeMutation((referralCode: string | undefined) =>
    request(() => api.POST('/v1/me/onboarding/complete', { body: { referralCode } })),
  );
export const useReplaceSkills = () =>
  useMeMutation((body: { teach: string[]; learn: string[] }) =>
    request(() => api.PUT('/v1/me/skills', { body })),
  );
export const useReplaceInterests = () =>
  useMeMutation((interestIds: string[]) =>
    request(() => api.PUT('/v1/me/interests', { body: { interestIds } })),
  );
export const useReplacePrompts = () =>
  useMeMutation((answers: { questionId: string; answer: string }[]) =>
    request(() => api.PUT('/v1/me/prompts', { body: { answers } })),
  );

// ── Photos ───────────────────────────────────────────────────────────────────────────
/** Ask for a signed slot, send the picture straight to storage, then register it. */
export async function uploadPhoto(file: Picture): Promise<Me> {
  const key = await uploadPicture(file, (body) =>
    request(() => api.POST('/v1/me/photos/upload-url', { body })),
  );
  return request(() => api.POST('/v1/me/photos', { body: { key } }));
}

export const useUploadPhoto = () => useMeMutation(uploadPhoto);
export const useSetMainPhoto = () =>
  useMeMutation((id: string) =>
    request(() =>
      api.PATCH('/v1/me/photos/{id}', { params: { path: { id } }, body: { isMain: true } }),
    ),
  );
export const useRemovePhoto = () =>
  useMeMutation((id: string) =>
    request(() => api.DELETE('/v1/me/photos/{id}', { params: { path: { id } } })),
  );

// ── Settings ─────────────────────────────────────────────────────────────────────────
export function useSettings() {
  return useQuery({ queryKey: ['settings'], queryFn: fetchSettings, staleTime: 60_000 });
}

/** Switches feel instant: the screen updates first, and rolls back if the server says no. */
export function useUpdateSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (patch: Partial<Settings>) =>
      request(() => api.PATCH('/v1/me/settings', { body: patch })),
    onMutate: async (patch) => {
      await queryClient.cancelQueries({ queryKey: ['settings'] });
      const previous = queryClient.getQueryData<Settings>(['settings']);
      if (previous) queryClient.setQueryData(['settings'], { ...previous, ...patch });
      return { previous };
    },
    onError: (_error, _patch, context) => {
      if (context?.previous) queryClient.setQueryData(['settings'], context.previous);
    },
    onSuccess: (settings) => queryClient.setQueryData(['settings'], settings),
  });
}

// ── Name / gender change requests ───────────────────────────────────────────────────
export function useChangeRequests() {
  return useQuery({
    queryKey: ['change-requests'],
    queryFn: () => request(() => api.GET('/v1/me/change-requests')),
  });
}
export function useCreateChangeRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (
      body:
        | { field: 'NAME'; newValue: string }
        | { field: 'GENDER'; newValue: 'MALE' | 'FEMALE' | 'OTHER' },
    ) => request(() => api.POST('/v1/me/change-requests', { body })),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['change-requests'] });
      void queryClient.invalidateQueries({ queryKey: ['me'] });
    },
  });
}

// ── Reference lists (public, cached for a day on the phone) ─────────────────────────
const DAY = 24 * 60 * 60 * 1000;
const fetchCities = async () => unwrap(await publicApi.GET('/v1/cities'));
export type City = Awaited<ReturnType<typeof fetchCities>>[number];
export const useCities = () =>
  useQuery({
    queryKey: ['ref', 'cities'],
    queryFn: fetchCities,
    staleTime: DAY,
  });
export const useSkills = () =>
  useQuery({
    queryKey: ['ref', 'skills', lang()],
    queryFn: async () =>
      unwrap(await publicApi.GET('/v1/skills', { params: { query: { lang: lang() } } })),
    staleTime: DAY,
  });
export const usePromptQuestions = () =>
  useQuery({
    queryKey: ['ref', 'prompts', lang()],
    queryFn: async () =>
      unwrap(await publicApi.GET('/v1/prompts', { params: { query: { lang: lang() } } })),
    staleTime: DAY,
  });
export const useInterests = () =>
  useQuery({
    queryKey: ['ref', 'interests', lang()],
    queryFn: async () =>
      unwrap(await publicApi.GET('/v1/interests', { params: { query: { lang: lang() } } })),
    staleTime: DAY,
  });
