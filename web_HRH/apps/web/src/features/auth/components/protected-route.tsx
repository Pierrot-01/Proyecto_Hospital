import { useEffect, type ReactNode } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { SESSION_QUERY_KEY, useSession } from '../hooks/use-session';
import { Skeleton } from '../../../shared/ui/skeleton';

export function ProtectedRoute({
  children,
  allowedRoles,
}: {
  children: ReactNode;
  allowedRoles?: string[];
}): React.JSX.Element {
  const { data, isPending, isError } = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  useEffect(() => {
    const alExpirar = (): void => {
      // Olvida la sesión guardada para que /login no reenvíe al portal con datos vencidos.
      queryClient.removeQueries({ queryKey: SESSION_QUERY_KEY });
      void navigate('/login', {
        replace: true,
        state: { from: location.pathname },
      });
    };
    window.addEventListener('hhrh:session-expired', alExpirar);
    return () => window.removeEventListener('hhrh:session-expired', alExpirar);
  }, [navigate, location.pathname, queryClient]);

  if (isPending) {
    return (
      <div className="app-content stack" aria-busy="true">
        <Skeleton width="40%" height="2rem" label="Verificando sesión" />
        <Skeleton height="6rem" />
      </div>
    );
  }

  if (isError || data === undefined) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  // Spec 008: con clave temporal solo se permite cambiarla.
  if (data.mustChangePassword === true && location.pathname !== '/app/change-password') {
    return <Navigate to="/app/change-password" replace />;
  }

  if (
    allowedRoles &&
    allowedRoles.length > 0 &&
    !allowedRoles.some((role) => data.roles.includes(role as (typeof data.roles)[number]))
  ) {
    return <Navigate to="/403" replace />;
  }

  return <>{children}</>;
}
