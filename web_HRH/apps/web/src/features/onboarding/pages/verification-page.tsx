import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../../../shared/lib/http-client';
import { Button } from '../../../shared/ui/button';
import {
  AlertCircleIcon,
  CheckCircleIcon,
  ClockIcon,
  ShieldCheckIcon,
  UploadIcon,
} from '../../../shared/ui/icons';
import { Skeleton } from '../../../shared/ui/skeleton';
import { SESSION_QUERY_KEY } from '../../auth/hooks/use-session';
import { onboardingApi } from '../api/onboarding.api';

type CampoFoto = 'documentFront' | 'documentBack' | 'selfie';

const FOTOS: { campo: CampoFoto; titulo: string; ayuda: string }[] = [
  { campo: 'documentFront', titulo: 'DNI · anverso', ayuda: 'La cara con su foto y sus datos, completa y legible.' },
  { campo: 'documentBack', titulo: 'DNI · reverso', ayuda: 'La cara posterior, completa y sin reflejos.' },
  { campo: 'selfie', titulo: 'Selfie con su DNI', ayuda: 'Su rostro y el DNI junto a su cara, ambos visibles.' },
];

const MAX_BYTES = 5 * 1024 * 1024;

/** Spec 008 · HU-R4: el paciente N1 solicita la verificación de su identidad. */
export function VerificationPage(): React.JSX.Element {
  const queryClient = useQueryClient();
  const estado = useQuery({ queryKey: ['identity-verification', 'me'], queryFn: ({ signal }) => onboardingApi.miVerificacion(signal) });
  const [archivos, setArchivos] = useState<Partial<Record<CampoFoto, File>>>({});
  const [vistas, setVistas] = useState<Partial<Record<CampoFoto, string>>>({});
  const [errorLocal, setErrorLocal] = useState<string | null>(null);

  useEffect(
    () => () => {
      Object.values(vistas).forEach((url) => url && URL.revokeObjectURL(url));
    },
    [vistas],
  );

  const enviar = useMutation({
    mutationFn: () =>
      onboardingApi.solicitarVerificacion({
        documentFront: archivos.documentFront!,
        documentBack: archivos.documentBack!,
        selfie: archivos.selfie!,
      }),
    onSuccess: async (res) => {
      queryClient.setQueryData(['identity-verification', 'me'], res);
      setArchivos({});
      setVistas({});
      await queryClient.invalidateQueries({ queryKey: SESSION_QUERY_KEY });
    },
  });

  const elegir = (campo: CampoFoto, archivo: File | undefined): void => {
    setErrorLocal(null);
    if (!archivo) return;
    if (!['image/jpeg', 'image/png'].includes(archivo.type)) {
      setErrorLocal('Use imágenes JPG o PNG.');
      return;
    }
    if (archivo.size > MAX_BYTES) {
      setErrorLocal('Cada imagen debe pesar como máximo 5 MB.');
      return;
    }
    setArchivos((a) => ({ ...a, [campo]: archivo }));
    setVistas((v) => ({ ...v, [campo]: URL.createObjectURL(archivo) }));
  };

  const completas = FOTOS.every((f) => archivos[f.campo]);
  const errorServidor = enviar.error instanceof ApiError ? enviar.error.message : enviar.error ? 'No se pudo enviar la solicitud.' : null;
  const solicitud = estado.data?.request ?? null;
  const puedeEnviar = estado.data?.accessLevel === 'N1' && solicitud?.status !== 'PENDIENTE';

  return (
    <div className="stack stack--lg">
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <span className="page-header__eyebrow">Mi cuenta</span>
          <h1>Verificar mi identidad</h1>
          <p className="page-header__desc">
            Para proteger su información, los resultados clínicos solo se muestran cuando Admisión confirma
            que la cuenta es suya. También puede verificarse en persona en ventanilla con su DNI.
          </p>
        </div>
      </header>

      {estado.isPending ? (
        <Skeleton height="6rem" label="Cargando el estado de su verificación" />
      ) : estado.data?.accessLevel === 'N2' ? (
        <div className="alert alert--success" role="status">
          <CheckCircleIcon size={20} />
          <div>
            <strong>Su identidad está verificada.</strong> Ya puede consultar sus resultados.{' '}
            <Link to="/app/results">Ir a Mis resultados</Link>
          </div>
        </div>
      ) : solicitud?.status === 'PENDIENTE' ? (
        <div className="alert alert--info" role="status">
          <ClockIcon size={20} />
          <div>
            <strong>Su solicitud está en revisión.</strong> Admisión la revisará y verá el resultado aquí.
            Enviada el {new Date(solicitud.createdAt).toLocaleString('es-PE')}.
          </div>
        </div>
      ) : solicitud?.status === 'RECHAZADA' ? (
        <div className="alert alert--error" role="alert">
          <AlertCircleIcon size={20} />
          <div>
            <strong>Su solicitud anterior fue rechazada.</strong> Motivo: {solicitud.rejectionReason}. Puede
            enviar nuevas fotos.
          </div>
        </div>
      ) : null}

      {puedeEnviar ? (
        <section className="card stack" aria-labelledby="fotos-titulo">
          <div className="row" style={{ gap: 'var(--space-2)' }}>
            <ShieldCheckIcon size={20} />
            <h2 id="fotos-titulo" style={{ margin: 0, fontSize: 'var(--text-lg)' }}>
              Adjunte tres fotos
            </h2>
          </div>
          <p className="small" style={{ margin: 0, color: 'var(--color-text-muted)' }}>
            JPG o PNG, máximo 5 MB cada una. Solo las verá el personal de Admisión y quedan protegidas por la
            Ley N.° 29733.
          </p>

          <div className="verify-grid">
            {FOTOS.map((f) => (
              <label key={f.campo} className={`verify-slot${archivos[f.campo] ? ' verify-slot--lista' : ''}`}>
                <input
                  type="file"
                  accept="image/jpeg,image/png"
                  capture={f.campo === 'selfie' ? 'user' : 'environment'}
                  className="sr-only"
                  onChange={(e) => elegir(f.campo, e.target.files?.[0])}
                />
                {vistas[f.campo] ? (
                  <img src={vistas[f.campo]} alt={`Vista previa: ${f.titulo}`} className="verify-slot__img" />
                ) : (
                  <span className="verify-slot__icon" aria-hidden="true">
                    <UploadIcon size={26} />
                  </span>
                )}
                <strong>{f.titulo}</strong>
                <span className="small">{archivos[f.campo] ? 'Toque para cambiar la foto' : f.ayuda}</span>
              </label>
            ))}
          </div>

          {errorLocal || errorServidor ? (
            <div className="alert alert--error" role="alert">
              <AlertCircleIcon size={18} />
              <p style={{ margin: 0 }}>{errorLocal ?? errorServidor}</p>
            </div>
          ) : null}

          <div className="row">
            <Button type="button" disabled={!completas} loading={enviar.isPending} onClick={() => enviar.mutate()}>
              Enviar solicitud de verificación
            </Button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
