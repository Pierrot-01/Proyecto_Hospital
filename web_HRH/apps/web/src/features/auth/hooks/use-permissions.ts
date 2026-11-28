import { useQuery } from '@tanstack/react-query';
import type { RoleCode } from '@hhrh/contracts';
import type { ReactNode } from 'react';
import { authApi } from '../api/auth.api';

/**
 * Hook para verificar roles y permisos del usuario autenticado en la interfaz.
 */
export function usePermissions() {
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: ({ signal }) => authApi.me(signal),
    staleTime: 60_000,
    retry: false,
  });

  const roles: RoleCode[] = data?.roles ?? [];
  const permissions: string[] = data?.permissions ?? [];

  const hasRole = (required: RoleCode | RoleCode[]): boolean => {
    if (roles.length === 0) return false;
    const requiredList = Array.isArray(required) ? required : [required];
    return requiredList.some((role) => roles.includes(role));
  };

  const hasPermission = (required: string | string[]): boolean => {
    if (permissions.length === 0) return false;
    const requiredList = Array.isArray(required) ? required : [required];
    return requiredList.some((perm) => permissions.includes(perm));
  };

  return {
    user: data ?? null,
    roles,
    permissions,
    isLoading,
    isAuthenticated: Boolean(data),
    isError,
    error,
    hasRole,
    hasPermission,
  };
}

export interface RequirePermissionProps {
  permission?: string | string[];
  role?: RoleCode | RoleCode[];
  fallback?: ReactNode;
  children: ReactNode;
}

/**
 * Componente que renderiza su contenido solo si el usuario autenticado
 * cuenta con el rol o permiso solicitado. En caso contrario, muestra fallback accesible o nada.
 */
export function RequirePermission({
  permission,
  role,
  fallback = null,
  children,
}: RequirePermissionProps): ReactNode {
  const { hasPermission, hasRole, isLoading } = usePermissions();

  if (isLoading) {
    return null;
  }

  if (role && !hasRole(role)) {
    return fallback;
  }

  if (permission && !hasPermission(permission)) {
    return fallback;
  }

  return children;
}
