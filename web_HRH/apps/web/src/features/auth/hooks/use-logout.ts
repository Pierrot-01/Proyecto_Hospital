import { useMutation, useQueryClient } from '@tanstack/react-query';
import { authApi } from '../api/auth.api';

export function useLogout() {
  const queryClient = useQueryClient();

  return useMutation<void, Error, void>({
    mutationFn: () => authApi.logout(),
    onSettled: () => {
      queryClient.clear();
    },
  });
}
