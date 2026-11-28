import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { AuditEvent } from '@hhrh/contracts';
import { Button } from '../../../shared/ui/button';
import { EmptyState } from '../../../shared/ui/empty-state';
import { Field } from '../../../shared/ui/field';
import {
  AlertCircleIcon,
  AlertTriangleIcon,
  CheckCircleIcon,
} from '../../../shared/ui/icons';
import { Skeleton } from '../../../shared/ui/skeleton';
import { auditApi } from '../api/audit.api';

function resultadoBadge(result: string): { clase: string; icono: React.JSX.Element } {
  if (result === 'SUCCESS') {
    return { clase: 'badge badge--success', icono: <CheckCircleIcon size={12} /> };
  }
  if (result === 'DENIED') {
    return { clase: 'badge badge--danger', icono: <AlertCircleIcon size={12} /> };
  }
  return { clase: 'badge badge--warning', icono: <AlertTriangleIcon size={12} /> };
}

export function AuditEventsPage(): React.JSX.Element {
  const [page, setPage] = useState(1);
  const [filterResult, setFilterResult] = useState<string>('');

  const { data, isLoading, error } = useQuery({
    queryKey: ['audit-events', page, filterResult],
    queryFn: ({ signal }) =>
      auditApi.listEvents(
        {
          page,
          pageSize: 20,
          result: filterResult || undefined,
        },
        signal,
      ),
  });

  const items = data?.items ?? [];

  return (
    <div className="stack">
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <span className="page-header__eyebrow">Trazabilidad Forense · Ley N° 29733</span>
          <h1>Bitácora Inmutable de Auditoría Forense</h1>
          <p className="page-header__desc">
            Registro estricto y append-only de accesos, aprobaciones y operaciones clínicas del
            hospital.
          </p>
        </div>
      </header>

      <section className="card row row--between" style={{ alignItems: 'flex-end' }}>
        <div style={{ minWidth: 240, flex: '0 1 320px' }}>
          <Field id="filtro-resultado" label="Filtrar por resultado">
            <select
              id="filtro-resultado"
              className="select"
              value={filterResult}
              onChange={(e) => {
                setFilterResult(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Todos los resultados</option>
              <option value="SUCCESS">Éxito (SUCCESS)</option>
              <option value="DENIED">Denegado (DENIED)</option>
              <option value="ERROR">Error (ERROR)</option>
            </select>
          </Field>
        </div>

        <span className="small muted tabular-nums">
          Total registrados: <strong>{data?.total ?? 0}</strong>
        </span>
      </section>

      {isLoading ? (
        <div className="card stack">
          <Skeleton height="2.25rem" label="Cargando bitácora de auditoría" />
          <Skeleton height="2.25rem" />
          <Skeleton height="2.25rem" />
        </div>
      ) : null}

      {error ? (
        <div role="alert" className="alert alert--error">
          <AlertCircleIcon size={18} />
          <div>No cuenta con alcance para consultar la bitácora o ocurrió un error.</div>
        </div>
      ) : null}

      {!isLoading && !error && items.length === 0 ? (
        <EmptyState
          illustration="documents"
          title="Sin eventos registrados"
          description="No se encontraron eventos de auditoría para los filtros aplicados."
        />
      ) : null}

      {!isLoading && items.length > 0 ? (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Secuencia</th>
                <th>Fecha (UTC)</th>
                <th>Evento</th>
                <th>Actor</th>
                <th>Acción</th>
                <th>Recurso</th>
                <th>Resultado</th>
                <th>IP Origen</th>
              </tr>
            </thead>
            <tbody>
              {items.map((ev: AuditEvent) => {
                const badge = resultadoBadge(ev.result);
                return (
                  <tr key={ev.id}>
                    <td className="mono">#{ev.sequence}</td>
                    <td className="small tabular-nums">
                      {new Date(ev.occurredAt).toLocaleString()}
                    </td>
                    <td>
                      <strong>{ev.eventType}</strong>
                    </td>
                    <td className="xs">
                      <span className="mono">
                        {ev.actorUserId ? ev.actorUserId.slice(0, 8) : 'Anónimo'}
                      </span>{' '}
                      <span className="muted">({ev.actorRoles.join(', ')})</span>
                    </td>
                    <td className="small">{ev.action}</td>
                    <td className="mono">
                      {ev.resourceType}
                      {ev.resourceId ? `:${ev.resourceId.slice(0, 8)}` : ''}
                    </td>
                    <td>
                      <span className={badge.clase}>
                        {badge.icono}
                        <span>{ev.result}</span>
                      </span>
                    </td>
                    <td className="mono">{ev.ipOrigin}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}

      <footer className="pagination">
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => setPage((p) => Math.max(1, p - 1))}
          disabled={page <= 1}
        >
          Anterior
        </Button>
        <span className="small muted tabular-nums">Página {page}</span>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => setPage((p) => p + 1)}
          disabled={items.length < 20}
        >
          Siguiente
        </Button>
      </footer>
    </div>
  );
}
