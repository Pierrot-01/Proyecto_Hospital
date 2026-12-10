import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { ScheduleResponse } from '@hhrh/contracts';
import { ApiError } from '../../../shared/lib/http-client';
import { Button } from '../../../shared/ui/button';
import { EmptyState } from '../../../shared/ui/empty-state';
import { Field } from '../../../shared/ui/field';
import { AlertCircleIcon, CheckCircleIcon } from '../../../shared/ui/icons';
import { Input } from '../../../shared/ui/input';
import { Skeleton } from '../../../shared/ui/skeleton';
import { doctorAgendaApi } from '../api/doctor-agenda.api';

const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const CLAVE = ['doctor-agenda'] as const;

function mensajeDe(error: unknown): string | null {
  if (!error) return null;
  return error instanceof ApiError ? error.message : 'No se pudo completar la acción.';
}

/** El médico registra los turnos semanales en los que atiende consultorio externo. */
export function DoctorAgendaPage(): React.JSX.Element {
  const qc = useQueryClient();
  const perfil = useQuery({ queryKey: [...CLAVE, 'perfil'], queryFn: ({ signal }) => doctorAgendaApi.perfil(signal) });
  const horarios = useQuery({
    queryKey: [...CLAVE, 'horarios'],
    queryFn: ({ signal }) => doctorAgendaApi.horarios(signal),
    enabled: perfil.isSuccess,
  });

  const [dia, setDia] = useState(1);
  const [inicio, setInicio] = useState('08:00');
  const [fin, setFin] = useState('12:00');
  const [duracion, setDuracion] = useState(20);
  const [consultorio, setConsultorio] = useState('');
  const [aviso, setAviso] = useState<string | null>(null);

  const refrescar = async (texto: string): Promise<void> => {
    setAviso(texto);
    await qc.invalidateQueries({ queryKey: [...CLAVE, 'horarios'] });
  };

  const agregar = useMutation({
    mutationFn: () =>
      doctorAgendaApi.agregar({ dayOfWeek: dia, startTime: inicio, endTime: fin, slotDurationMinutes: duracion, consultorio }),
    onSuccess: () => refrescar('Turno agregado. Los pacientes ya pueden reservar en ese horario.'),
  });
  const quitar = useMutation({
    mutationFn: (id: string) => doctorAgendaApi.quitar(id),
    onSuccess: () => refrescar('Turno retirado. Las citas ya reservadas se mantienen.'),
  });

  const cupos = (h: Pick<ScheduleResponse, 'startTime' | 'endTime' | 'slotDurationMinutes'>): number => {
    const [hi, mi] = h.startTime.split(':').map(Number);
    const [hf, mf] = h.endTime.split(':').map(Number);
    const minutos = (hf ?? 0) * 60 + (mf ?? 0) - ((hi ?? 0) * 60 + (mi ?? 0));
    return minutos > 0 ? Math.floor(minutos / h.slotDurationMinutes) : 0;
  };

  const error = mensajeDe(agregar.error) ?? mensajeDe(quitar.error);

  return (
    <div className="stack stack--lg">
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <span className="page-header__eyebrow">Área clínica</span>
          <h1>Mi agenda de consultorio</h1>
          <p className="page-header__desc">
            Registre los días y horas en que atiende. El sistema genera los cupos que los pacientes pueden
            reservar.
          </p>
        </div>
      </header>

      {perfil.isPending ? (
        <Skeleton height="5rem" label="Cargando su perfil" />
      ) : perfil.isError ? (
        <div className="alert alert--error" role="alert">
          <AlertCircleIcon size={18} />
          <p style={{ margin: 0 }}>{mensajeDe(perfil.error)}</p>
        </div>
      ) : (
        <>
          <section className="card agenda-perfil" aria-label="Datos del médico">
            <div>
              <span className="agenda-perfil__etiqueta">Médico</span>
              <strong>{perfil.data.fullName}</strong>
            </div>
            <div>
              <span className="agenda-perfil__etiqueta">CMP</span>
              <strong>{perfil.data.cmpNumber}</strong>
            </div>
            <div>
              <span className="agenda-perfil__etiqueta">Especialidad</span>
              <strong>{perfil.data.specialtyName}</strong>
              <span className="small">La asigna el administrador al validar su colegiatura.</span>
            </div>
          </section>

          {aviso ? (
            <div className="alert alert--success" role="status">
              <CheckCircleIcon size={18} />
              <p style={{ margin: 0 }}>{aviso}</p>
            </div>
          ) : null}
          {error ? (
            <div className="alert alert--error" role="alert">
              <AlertCircleIcon size={18} />
              <p style={{ margin: 0 }}>{error}</p>
            </div>
          ) : null}

          <section className="card stack" aria-labelledby="agenda-nuevo">
            <h2 id="agenda-nuevo" style={{ margin: 0, fontSize: 'var(--text-lg)' }}>
              Agregar turno semanal
            </h2>
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                setAviso(null);
                agregar.mutate();
              }}
            >
              <div className="form-grid">
                <Field id="ag-dia" label="Día" required>
                  <select id="ag-dia" className="select" value={dia} onChange={(e) => setDia(Number(e.target.value))}>
                    {DIAS.map((d, i) => (
                      <option key={d} value={i + 1}>
                        {d}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field id="ag-inicio" label="Hora de inicio" required>
                  <Input id="ag-inicio" type="time" step={300} value={inicio} onChange={(e) => setInicio(e.target.value)} required />
                </Field>
                <Field id="ag-fin" label="Hora de fin" required>
                  <Input id="ag-fin" type="time" step={300} value={fin} onChange={(e) => setFin(e.target.value)} required />
                </Field>
                <Field id="ag-duracion" label="Minutos por cupo" hint="Entre 5 y 120." required>
                  <Input
                    id="ag-duracion"
                    type="number"
                    min={5}
                    max={120}
                    step={5}
                    value={duracion}
                    onChange={(e) => setDuracion(Number(e.target.value))}
                    required
                  />
                </Field>
                <Field id="ag-consultorio" label="Consultorio" required>
                  <Input
                    id="ag-consultorio"
                    value={consultorio}
                    maxLength={80}
                    placeholder="Ej. Consultorio 12 - Bloque B"
                    onChange={(e) => setConsultorio(e.target.value)}
                    required
                  />
                </Field>
              </div>
              <p className="small" style={{ margin: 0, color: 'var(--color-text-muted)' }}>
                Este turno genera {cupos({ startTime: inicio, endTime: fin, slotDurationMinutes: duracion || 1 })} cupos
                por semana.
              </p>
              <div className="row row--end">
                <Button type="submit" loading={agregar.isPending} disabled={consultorio.trim().length < 2}>
                  Agregar turno
                </Button>
              </div>
            </form>
          </section>

          <section className="card stack" aria-labelledby="agenda-lista">
            <h2 id="agenda-lista" style={{ margin: 0, fontSize: 'var(--text-lg)' }}>
              Mis turnos vigentes
            </h2>
            {horarios.isPending ? (
              <Skeleton height="5rem" label="Cargando sus turnos" />
            ) : (horarios.data ?? []).length === 0 ? (
              <EmptyState
                illustration="documents"
                title="Aún no registra turnos"
                description="Agregue su primer turno para que los pacientes puedan reservar citas con usted."
              />
            ) : (
              <ul className="agenda-lista">
                {(horarios.data ?? []).map((h) => (
                  <li key={h.id} className="agenda-lista__item">
                    <div>
                      <strong>{DIAS[h.dayOfWeek - 1]}</strong>
                      <span>
                        {h.startTime} – {h.endTime} · {h.consultorio}
                      </span>
                      <span className="small">
                        Cupos de {h.slotDurationMinutes} min · {cupos(h)} por turno
                      </span>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      loading={quitar.isPending && quitar.variables === h.id}
                      onClick={() => {
                        setAviso(null);
                        if (window.confirm(`¿Retirar el turno del ${DIAS[h.dayOfWeek - 1]} ${h.startTime}–${h.endTime}?`)) {
                          quitar.mutate(h.id);
                        }
                      }}
                    >
                      Retirar
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
