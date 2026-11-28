import { useQuery } from '@tanstack/react-query';
import { authApi } from '../api/auth.api';

export function useCsrf() {
  return useQuery({
    queryKey: ['auth', 'csrf'],
    queryFn: ({ signal }) => authApi.csrf(signal),
    staleTime: 5 * 60_000,
    retry: 1,
  });
}
