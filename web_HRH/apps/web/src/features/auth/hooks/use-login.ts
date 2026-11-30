import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { LoginRequest, LoginResponse } from '@hhrh/contracts';
import { asegurarCsrf, authApi } from '../api/auth.api';
import { SESSION_QUERY_KEY } from './use-session';

export function useLogin() {
  const queryClient = useQueryClient();

  return useMutation<LoginResponse, Error, LoginRequest>({
    mutationFn: async (body) => {
      await asegurarCsrf();
      return authApi.login(body);
    },
    onSuccess: async (data) => {
      queryClient.setQueryData(SESSION_QUERY_KEY, data.user);
      // Spec 008: /auth/me trae el nivel de acceso y si la clave es temporal.
      await queryClient
        .fetchQuery({
          queryKey: SESSION_QUERY_KEY,
          queryFn: ({ signal }) => authApi.me(signal),
          staleTime: 0,
        })
        .catch(() => undefined);
    },
  });
}
