import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { RepresentationSummary } from '@hhrh/contracts';
import { ApiError } from '../../../shared/lib/http-client';
import { Button } from '../../../shared/ui/button';
import { Dialog } from '../../../shared/ui/dialog';
import { EmptyState } from '../../../shared/ui/empty-state';
import { Field } from '../../../shared/ui/field';
import {
  AlertCircleIcon,
  CheckCircleIcon,
  ClockIcon,
  FileTextIcon,
} from '../../../shared/ui/icons';
import { Input } from '../../../shared/ui/input';
import { Skeleton } from '../../../shared/ui/skeleton';
import { useToast } from '../../../shared/ui/toast-context';
import { useSession } from '../../auth/hooks/use-session';
import { representationsApi } from '../api/representations.api';

export function RepresentationsPage(): React.JSX.Element {
  const queryClient = useQueryClient();
  const { data: usuario } = useSession();
  const { mostrar } = useToast();

  const esAdmision = usuario?.roles.includes('AGENTE_ADMISION') ?? false;
  const [statusFilter, setStatusFilter] = useState<string>(esAdmision ? 'PENDIENTE' : '');
  const [actionError, setActionError] = useState<string | null>(null);

  const [approveTarget, setApproveTarget] = useState<RepresentationSummary | null>(null);
  const [verificationRef, setVerificationRef] = useState('');
  const [startsAt, setStartsAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [endsAt, setEndsAt] = useState(
    () => new Date(Date.now() + 90 * 24 * 3600 * 1000).toISOString().slice(0, 10),
  );

  const [rejectTarget, setRejectTarget] = useState<RepresentationSummary | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const [revokeTarget, setRevokeTarget] = useState<RepresentationSummary | null>(null);
  const [revokeReason, setRevokeReason] = useState('');

  const listQuery = useQuery({
    queryKey: ['representations', statusFilter],
    queryFn: ({ signal }) =>
      representationsApi.list(
        { ...(statusFilter ? { status: statusFilter } : {}), page: 1, pageSize: 50 },
        signal,
      ),
  });

  const approveMutation = useMutation({
    mutationFn: () => {
      if (!approveTarget) throw new Error('Solicitud no seleccionada.');
      return representationsApi.approve(approveTarget.id, {
        verificationReference: verificationRef.trim(),
        startsAt: new Date(`${startsAt}T00:00:00.000Z`).toISOString(),
        endsAt: new Date(`${endsAt}T23:59:59.000Z`).toISOString(),
      });
    },
    onSuccess: async () => {
      setActionError(null);
      setApproveTarget(null);
      setVerificationRef('');
      mostrar('Representación aprobada', { tone: 'success' });
      await queryClient.invalidateQueries({ queryKey: ['representations'] });
    },
    onError: (err: unknown) => {
      setActionError(err instanceof ApiError ? err.message : 'No se pudo aprobar la solicitud.');
    },
  });

  const rejectMutation = useMutation({
    mutationFn: () => {
      if (!rejectTarget) throw new Error('Solicitud no seleccionada.');
      return representationsApi.reject(rejectTarget.id, { reason: rejectReason.trim() });
    },
    onSuccess: async () => {
      setActionError(null);
      setRejectTarget(null);
      setRejectReason('');
      mostrar('Solicitud rechazada', { tone: 'success' });
      await queryClient.invalidateQueries({ queryKey: ['representations'] });
    },
    onError: (err: unknown) => {
      setActionError(err instanceof ApiError ? err.message : 'No se pudo rechazar la solicitud.');
    },
  });

  const revokeMutation = useMutation({
    mutationFn: () => {
      if (!revokeTarget) throw new Error('Vínculo no seleccionado.');
      return representationsApi.revoke(
        revokeTarget.id,
        revokeReason.trim() ? revokeReason.trim() : undefined,
      );
    },
    onSuccess: async () => {
      setActionError(null);
      setRevokeTarget(null);
      setRevokeReason('');
      mostrar('Representación revocada de inmediato', { tone: 'success' });
      await queryClient.invalidateQueries({ queryKey: ['representations'] });
    },
    onError: (err: unknown) => {
      setActionError(err instanceof ApiError ? err.message : 'No se pudo revocar el vínculo.');
    },
  });

  const items = listQuery.data?.items ?? [];

  return (
    <div className="stack">
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <span className="page-header__eyebrow">Vínculos familiares y tutela</span>
          <h1>Representaciones Legales y Vínculos Autorizados</h1>
          <p className="page-header__desc">
            {esAdmision
              ? 'Verificación presencial de constancias, aprobación, rechazo y revocación de vínculos de representación.'
              : 'Consulte y gestione las autorizaciones vigentes para citas y resultados de familiares o dependientes.'}
          </p>
        </div>
      </header>

      <section className="card">
        <div className="filter-bar" style={{ maxWidth: 320 }}>
          <Field id="rep-status-filter" label="Filtrar por estado">
            <select
              id="rep-status-filter"
              className="select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">Todos</option>
              <option value="PENDIENTE">PENDIENTE</option>
              <option value="ACTIVA">ACTIVA</option>
              <option value="RECHAZADA">RECHAZADA</option>
              <option value="REVOCADA">REVOCADA</option>
              <option value="VENCIDA">VENCIDA</option>
            </select>
          </Field>
        </div>
      </section>

      {actionError ? (
        <div role="alert" className="alert alert--error">
          <AlertCircleIcon size={18} />
          <div>{actionError}</div>
        </div>
      ) : null}

      {listQuery.isPending ? (
        <div className="card stack">
          <Skeleton height="4.5rem" label="Cargando representaciones" />
          <Skeleton height="4.5rem" label="Cargando representaciones" />
        </div>
      ) : listQuery.isError ? (
        <div role="alert" className="alert alert--error">
          <AlertCircleIcon size={18} />
          <div>
            {listQuery.error instanceof ApiError
              ? listQuery.error.message
              : 'Ocurrió un error al cargar las representaciones.'}
          </div>
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          illustration="documents"
          title="Sin representaciones en esta vista"
          description="No existen vínculos registrados para el filtro seleccionado."
        />
      ) : (
        <div className="stack">
          {items.map((rep) => {
            const esActiva = rep.status === 'ACTIVA';
            const esPendiente = rep.status === 'PENDIENTE';
            const esNegativa = rep.status === 'REVOCADA' || rep.status === 'RECHAZADA';

            return (
              <article
                key={rep.id}
                className={`card row row--between${esActiva ? ' card--accent' : ''}`}
              >
                <div className="stack stack--tight">
                  <div className="row" style={{ gap: 'var(--space-2)' }}>
                    <strong className="mono">Paciente: {rep.patientId.slice(0, 8)}…</strong>
                    <span
                      className={
                        esActiva
                          ? 'badge badge--success'
                          : esNegativa
                            ? 'badge badge--danger'
                            : esPendiente
                              ? 'badge badge--warning'
                              : 'badge'
                      }
                    >
                      {esActiva ? (
                        <CheckCircleIcon size={13} />
                      ) : esPendiente ? (
                        <ClockIcon size={13} />
                      ) : null}
                      <span>{rep.status}</span>
                    </span>
                    {rep.hasEvidence ? (
                      <span className="badge badge--info">
                        <FileTextIcon size={13} />
                        <span>Con constancia</span>
                      </span>
                    ) : null}
                  </div>
                  <p className="small muted" style={{ margin: 0 }}>
                    Alcances: <strong>{rep.scopes.join(', ')}</strong>
                    {rep.startsAt && rep.endsAt
                      ? ` · Vigencia: ${new Date(rep.startsAt).toLocaleDateString('es-PE')} – ${new Date(rep.endsAt).toLocaleDateString('es-PE')}`
                      : ''}
                  </p>
                  {rep.rejectionReason ? (
                    <p className="small muted" style={{ margin: 0 }}>
                      Motivo: {rep.rejectionReason}
                    </p>
                  ) : null}
                </div>

                <div className="row" style={{ gap: 'var(--space-2)' }}>
                  {esAdmision && rep.status === 'PENDIENTE' ? (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="primary"
                        onClick={() => {
                          setActionError(null);
                          setApproveTarget(rep);
                        }}
                      >
                        Aprobar con constancia
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="danger"
                        onClick={() => {
                          setActionError(null);
                          setRejectTarget(rep);
                        }}
                      >
                        Rechazar
                      </Button>
                    </>
                  ) : null}

                  {rep.status === 'ACTIVA' ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="danger"
                      onClick={() => {
                        setActionError(null);
                        setRevokeTarget(rep);
                      }}
                    >
                      Revocar
                    </Button>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Dialog
        open={approveTarget !== null}
        onOpenChange={(open) => {
          if (!open) setApproveTarget(null);
        }}
        title="Aprobar representación en Admisión"
        description="Registre la constancia documental verificada presencialmente y el intervalo de vigencia."
      >
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            approveMutation.mutate();
          }}
        >
          <Field id="rep-approve-ref" label="Constancia documental verificada" required>
            <Input
              id="rep-approve-ref"
              value={verificationRef}
              onChange={(e) => setVerificationRef(e.target.value)}
              placeholder="Ej. Partida de nacimiento N° 009841 verificada en ventanilla"
              required
            />
          </Field>
          <div className="form-grid">
            <Field id="rep-approve-start" label="Vigente desde" required>
              <Input
                id="rep-approve-start"
                type="date"
                value={startsAt}
                onChange={(e) => setStartsAt(e.target.value)}
                required
              />
            </Field>
            <Field id="rep-approve-end" label="Vigente hasta" required>
              <Input
                id="rep-approve-end"
                type="date"
                value={endsAt}
                onChange={(e) => setEndsAt(e.target.value)}
                required
              />
            </Field>
          </div>
          <div className="row row--end">
            <Button
              type="submit"
              variant="primary"
              disabled={verificationRef.trim().length < 5}
              loading={approveMutation.isPending}
            >
              Confirmar aprobación
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={rejectTarget !== null}
        onOpenChange={(open) => {
          if (!open) setRejectTarget(null);
        }}
        title="Rechazar solicitud de representación"
      >
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            rejectMutation.mutate();
          }}
        >
          <Field id="rep-reject-reason" label="Motivo de rechazo" required>
            <Input
              id="rep-reject-reason"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Indique el motivo por el cual no se acredita el vínculo"
              required
            />
          </Field>
          <div className="row row--end">
            <Button
              type="submit"
              variant="danger"
              disabled={rejectReason.trim().length < 5}
              loading={rejectMutation.isPending}
            >
              Confirmar rechazo
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={revokeTarget !== null}
        onOpenChange={(open) => {
          if (!open) setRevokeTarget(null);
        }}
        title="Revocar representación activa"
        description="El corte de acceso a citas y resultados del paciente es inmediato."
      >
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            revokeMutation.mutate();
          }}
        >
          <Field id="rep-revoke-reason" label="Motivo (opcional)">
            <Input
              id="rep-revoke-reason"
              value={revokeReason}
              onChange={(e) => setRevokeReason(e.target.value)}
              placeholder="Ej. Solicitud del titular"
            />
          </Field>
          <div className="row row--end">
            <Button type="submit" variant="danger" loading={revokeMutation.isPending}>
              Confirmar revocación
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
