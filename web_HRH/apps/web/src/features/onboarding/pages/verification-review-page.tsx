import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { IdentityVerificationItem } from '@hhrh/contracts';
import { ApiError } from '../../../shared/lib/http-client';
import { Button } from '../../../shared/ui/button';
import { EmptyState } from '../../../shared/ui/empty-state';
import { AlertCircleIcon, CheckCircleIcon } from '../../../shared/ui/icons';
import { Skeleton } from '../../../shared/ui/skeleton';
import { onboardingApi } from '../api/onboarding.api';

/** Spec 008 · HU-R5: Admisión revisa las solicitudes de verificación de identidad. */
export function VerificationReviewPage(): React.JSX.Element {
  const queryClient = useQueryClient();
  const pendientes = useQuery({ queryKey: ['identity-verification', 'pending'], queryFn: ({ signal }) => onboardingApi.pendientes(signal) });
  const [seleccion, setSeleccion] = useState<IdentityVerificationItem | null>(null);
  const [motivo, setMotivo] = useState('');
  const [aviso, setAviso] = useState<string | null>(null);

  const fotos = useQuery({
    queryKey: ['identity-verification', 'files', seleccion?.id],
    queryFn: ({ signal }) => onboardingApi.archivos(seleccion!.id, signal),
    enabled: seleccion !== null,
    staleTime: 60_000,
  });

  const terminar = async (texto: string): Promise<void> => {
    setAviso(texto);
    setSeleccion(null);
    setMotivo('');
    await queryClient.invalidateQueries({ queryKey: ['identity-verification', 'pending'] });
  };

  const aprobar = useMutation({
    mutationFn: (id: string) => onboardingApi.aprobar(id),
    onSuccess: () => terminar('Solicitud aprobada: el paciente ya puede ver sus resultados.'),
  });
  const rechazar = useMutation({
    mutationFn: (p: { id: string; motivo: string }) => onboardingApi.rechazar(p.id, p.motivo),
    onSuccess: () => terminar('Solicitud rechazada. El paciente verá el motivo y podrá reenviar sus fotos.'),
  });

  const errorAccion = [aprobar.error, rechazar.error].find(Boolean);
  const mensajeError = errorAccion instanceof ApiError ? errorAccion.message : errorAccion ? 'No se pudo completar la acción.' : null;

  return (
    <div className="stack stack--lg">
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <span className="page-header__eyebrow">Admisión</span>
          <h1>Verificación de identidad</h1>
          <p className="page-header__desc">
            Compare la selfie con la foto del DNI y confirme que los datos coinciden con la cuenta. Al
            aprobar, el paciente podrá ver sus resultados clínicos.
          </p>
        </div>
      </header>

      {aviso ? (
        <div className="alert alert--success" role="status">
          <CheckCircleIcon size={18} />
          <p style={{ margin: 0 }}>{aviso}</p>
        </div>
      ) : null}

      {pendientes.isPending ? (
        <Skeleton height="6rem" label="Cargando solicitudes" />
      ) : (pendientes.data ?? []).length === 0 ? (
        <EmptyState illustration="documents" title="No hay solicitudes pendientes" description="Cuando un paciente envíe sus fotos, aparecerá aquí." />
      ) : (
        <div className="split-view">
          <ul className="verify-list" aria-label="Solicitudes pendientes">
            {(pendientes.data ?? []).map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  className={`verify-list__item${seleccion?.id === s.id ? ' verify-list__item--activa' : ''}`}
                  aria-pressed={seleccion?.id === s.id}
                  onClick={() => {
                    setSeleccion(s);
                    setAviso(null);
                    setMotivo('');
                  }}
                >
                  <strong>{s.fullName}</strong>
                  <span>
                    {s.documentType} {s.documentNumber}
                  </span>
                  <span className="small">Enviada el {new Date(s.createdAt).toLocaleString('es-PE')}</span>
                </button>
              </li>
            ))}
          </ul>

          <section className="card stack" aria-live="polite">
            {seleccion === null ? (
              <p style={{ margin: 0, color: 'var(--color-text-muted)' }}>Seleccione una solicitud para revisarla.</p>
            ) : (
              <>
                <h2 style={{ margin: 0, fontSize: 'var(--text-lg)' }}>
                  {seleccion.fullName} · {seleccion.documentType} {seleccion.documentNumber}
                </h2>
                {fotos.isPending ? (
                  <Skeleton height="10rem" label="Cargando fotos" />
                ) : fotos.data ? (
                  <div className="verify-grid">
                    {[
                      ['DNI · anverso', fotos.data.documentFrontUrl],
                      ['DNI · reverso', fotos.data.documentBackUrl],
                      ['Selfie con DNI', fotos.data.selfieUrl],
                    ].map(([titulo, url]) => (
                      <figure key={titulo} className="verify-photo">
                        <img src={url} alt={`${titulo} de ${seleccion.fullName}`} />
                        <figcaption>{titulo}</figcaption>
                      </figure>
                    ))}
                  </div>
                ) : (
                  <p>No se pudieron cargar las fotos.</p>
                )}

                {mensajeError ? (
                  <div className="alert alert--error" role="alert">
                    <AlertCircleIcon size={18} />
                    <p style={{ margin: 0 }}>{mensajeError}</p>
                  </div>
                ) : null}

                <label className="field">
                  <span className="field__label">Motivo de rechazo (si corresponde)</span>
                  <textarea
                    className="textarea"
                    value={motivo}
                    maxLength={240}
                    onChange={(e) => setMotivo(e.target.value)}
                    placeholder="Ej.: la selfie no permite ver el rostro completo."
                  />
                </label>

                <div className="row">
                  <Button type="button" loading={aprobar.isPending} onClick={() => aprobar.mutate(seleccion.id)}>
                    <CheckCircleIcon size={16} /> Aprobar
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    disabled={motivo.trim().length < 10}
                    loading={rechazar.isPending}
                    onClick={() => rechazar.mutate({ id: seleccion.id, motivo })}
                  >
                    Rechazar
                  </Button>
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
