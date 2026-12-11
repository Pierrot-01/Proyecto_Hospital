import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { SessionSummary } from '@hhrh/contracts';
import { ApiError } from '../../../shared/lib/http-client';
import { authApi } from '../api/auth.api';
import { useToast } from '../../../shared/ui/toast-context';
import { Button } from '../../../shared/ui/button';
import { AlertCircleIcon, CheckCircleIcon, LaptopIcon } from '../../../shared/ui/icons';
import { Skeleton } from '../../../shared/ui/skeleton';
import { Table, type Column } from '../../../shared/ui/table';

/** Resume el agente de usuario en «Navegador · Sistema» para que se lea de un vistazo. */
function describirDispositivo(agente: string | null | undefined): string {
  if (!agente) return 'No disponible';
  const navegador = /Edg\//.test(agente)
    ? 'Edge'
    : /OPR\//.test(agente)
      ? 'Opera'
      : /Firefox\//.test(agente)
        ? 'Firefox'
        : /Chrome\//.test(agente)
          ? 'Chrome'
          : /Safari\//.test(agente)
            ? 'Safari'
            : null;
  const sistema = /Android/.test(agente)
    ? 'Android'
    : /iPhone|iPad/.test(agente)
      ? 'iOS'
      : /Windows/.test(agente)
        ? 'Windows'
        : /Mac OS X/.test(agente)
          ? 'macOS'
          : /Linux/.test(agente)
            ? 'Linux'
            : null;
  if (navegador && sistema) return `${navegador} · ${sistema}`;
  return navegador ?? sistema ?? agente.split(/[\s(]/)[0] ?? agente;
}

const formatoFecha = new Intl.DateTimeFormat('es-PE', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

function fecha(iso: string): string {
  return formatoFecha.format(new Date(iso));
}

export function SessionsPage(): React.JSX.Element {
  const queryClient = useQueryClient();
  const { mostrar } = useToast();

  const sesiones = useQuery({
    queryKey: ['auth', 'sessions'],
    queryFn: ({ signal }) => authApi.sessions(signal),
    staleTime: 15_000,
  });

  const revocar = useMutation<void, Error, string>({
    mutationFn: (sessionId) => authApi.revokeSession(sessionId),
    onSuccess: async () => {
      mostrar('Sesión revocada', { tone: 'success' });
      await queryClient.invalidateQueries({ queryKey: ['auth', 'sessions'] });
    },
    onError: (error) => {
      mostrar('No se pudo revocar la sesión', {
        tone: 'error',
        ...(error instanceof ApiError ? { description: error.message } : {}),
      });
    },
  });

  const columnas: Array<Column<SessionSummary>> = [
    {
      key: 'ip',
      header: 'Dirección IP',
      render: (sesion) => <span className="mono">{sesion.ipOrigin}</span>,
    },
    {
      key: 'dispositivo',
      header: 'Dispositivo',
      render: (sesion) => (
        <span className="small" title={sesion.userAgent ?? undefined}>
          {describirDispositivo(sesion.userAgent)}
        </span>
      ),
    },
    {
      key: 'actividad',
      header: 'Última actividad',
      render: (sesion) => <span className="small tabular-nums">{fecha(sesion.lastSeenAt)}</span>,
    },
    {
      key: 'expira',
      header: 'Expira',
      render: (sesion) => (
        <span className="small tabular-nums">{fecha(sesion.absoluteExpiresAt)}</span>
      ),
    },
    {
      key: 'estado',
      header: 'Estado',
      render: (sesion) =>
        sesion.current ? (
          <span className="badge badge--success">
            <CheckCircleIcon size={13} />
            <span>Sesión actual</span>
          </span>
        ) : (
          <span className="badge badge--info">
            <LaptopIcon size={13} />
            <span>Activa</span>
          </span>
        ),
    },
    {
      key: 'acciones',
      header: 'Acciones',
      render: (sesion) => (
        <Button
          variant="danger-outline"
          size="sm"
          disabled={sesion.current || revocar.isPending}
          onClick={() => revocar.mutate(sesion.id)}
          aria-label={
            sesion.current
              ? 'La sesión actual se cierra con el botón Salir'
              : `Revocar sesión desde ${sesion.ipOrigin}`
          }
        >
          Revocar
        </Button>
      ),
    },
  ];

  return (
    <div className="stack">
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <span className="page-header__eyebrow">Seguridad de cuenta</span>
          <h1 id="sesiones-titulo">Sesiones activas</h1>
          <p className="page-header__desc">
            Revise los dispositivos con acceso abierto a su cuenta y cierre los que no reconozca.
          </p>
        </div>
      </header>

      <section className="card" aria-labelledby="sesiones-titulo">
        {sesiones.isPending ? (
          <div className="stack">
            <Skeleton height="2.25rem" />
            <Skeleton height="2.25rem" />
            <Skeleton height="2.25rem" />
          </div>
        ) : sesiones.isError ? (
          <div className="alert alert--error" role="alert">
            <AlertCircleIcon size={18} />
            <div>
              No se pudieron cargar las sesiones. Recargue la página e intente nuevamente.
            </div>
          </div>
        ) : (
          <Table
            columns={columnas}
            items={sesiones.data.items}
            getKey={(sesion) => sesion.id}
            caption="Sesiones registradas para su cuenta"
            emptyMessage="No hay sesiones activas."
          />
        )}
      </section>
    </div>
  );
}
