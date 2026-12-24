import { useQuery } from '@tanstack/react-query';
import { api, request } from '@/lib/api';

const fetchRecap = () => request(() => api.GET('/v1/recaps/latest'));
export type Recap = NonNullable<Awaited<ReturnType<typeof fetchRecap>>['recap']>;

/** The last full week in my city, and my own part in it. */
export const useRecap = () => useQuery({ queryKey: ['recap'], queryFn: fetchRecap });
