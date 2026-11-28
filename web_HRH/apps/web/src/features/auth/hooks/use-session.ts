import { useQuery } from '@tanstack/react-query';
import { authApi } from '../api/auth.api';

export const SESSION_QUERY_KEY = ['auth', 'me'] as const;

export function useSession() {
  return useQuery({
    queryKey: SESSION_QUERY_KEY,
    queryFn: ({ signal }) => authApi.me(signal),
    retry: false,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
}
