import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '../../../shared/lib/http-client';
import { Button } from '../../../shared/ui/button';
import { EmptyState } from '../../../shared/ui/empty-state';
import { Field } from '../../../shared/ui/field';
import { AlertCircleIcon, CalendarIcon, CheckCircleIcon, UsersIcon } from '../../../shared/ui/icons';
import { Input } from '../../../shared/ui/input';
import { Skeleton } from '../../../shared/ui/skeleton';
import { useToast } from '../../../shared/ui/toast-context';
import { schedulesApi } from '../api/schedules.api';

type ScheduleTab = 'specialties' | 'doctors' | 'schedules';

const DIAS_SEMANA = [
  { value: 1, label: 'Lunes' },
  { value: 2, label: 'Martes' },
  { value: 3, label: 'Miércoles' },
  { value: 4, label: 'Jueves' },
  { value: 5, label: 'Viernes' },
  { value: 6, label: 'Sábado' },
  { value: 7, label: 'Domingo' },
];

export function SchedulesAdminPage(): React.JSX.Element {
  const queryClient = useQueryClient();
  const { mostrar } = useToast();
  const [tab, setTab] = useState<ScheduleTab>('specialties');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Especialidad
  const [specCode, setSpecCode] = useState('');
  const [specName, setSpecName] = useState('');
  const [specDesc, setSpecDesc] = useState('');

  // Médico
  const [docUserId, setDocUserId] = useState('');
  const [docSpecialtyId, setDocSpecialtyId] = useState('');
  const [docCmp, setDocCmp] = useState('');
  const [docRne, setDocRne] = useState('');

  // Agenda semanal
  const [schDoctorId, setSchDoctorId] = useState('');
  const [schDay, setSchDay] = useState(1);
  const [schStart, setSchStart] = useState('08:00');
  const [schEnd, setSchEnd] = useState('12:00');
  const [schDuration, setSchDuration] = useState(20);
  const [schConsultorio, setSchConsultorio] = useState('Consultorio 101');

  // Bloqueo fuerza mayor
  const [blockDoctorId, setBlockDoctorId] = useState('');
  const [blockDate, setBlockDate] = useState('');
  const [blockReason, setBlockReason] = useState('');

  const specialtiesQuery = useQuery({
    queryKey: ['admin', 'specialties'],
    queryFn: ({ signal }) => schedulesApi.listSpecialties(true, signal),
  });

  const doctorsQuery = useQuery({
    queryKey: ['admin', 'doctors'],
    queryFn: ({ signal }) => schedulesApi.listDoctors(true, signal),
  });

  const schedulesQuery = useQuery({
    queryKey: ['admin', 'schedules'],
    queryFn: ({ signal }) => schedulesApi.listSchedules(signal),
  });

  const createSpecMutation = useMutation({
    mutationFn: () =>
      schedulesApi.createSpecialty({
        code: specCode.trim().toUpperCase(),
        name: specName.trim(),
        description: specDesc.trim(),
      }),
    onSuccess: async (created) => {
      setErrorMsg(null);
      setSpecCode('');
      setSpecName('');
      setSpecDesc('');
      mostrar('Especialidad creada', {
        description: `${created.code} · ${created.name}`,
        tone: 'success',
      });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'specialties'] });
    },
    onError: (err: unknown) => {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Error al crear especialidad.',
      );
    },
  });

  const toggleSpecMutation = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      schedulesApi.updateSpecialty(id, { active }),
    onSuccess: async () => {
      setErrorMsg(null);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'specialties'] });
    },
    onError: (err: unknown) => {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'No se pudo actualizar la especialidad.',
      );
    },
  });

  const registerDoctorMutation = useMutation({
    mutationFn: () =>
      schedulesApi.registerDoctor({
        userId: docUserId.trim(),
        specialtyId: docSpecialtyId,
        cmpNumber: docCmp.trim(),
        ...(docRne.trim() ? { rneNumber: docRne.trim() } : {}),
      }),
    onSuccess: async (created) => {
      setErrorMsg(null);
      setDocUserId('');
      setDocCmp('');
      setDocRne('');
      mostrar('Médico vinculado', {
        description: `${created.fullName} (${created.cmpNumber})`,
        tone: 'success',
      });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'doctors'] });
    },
    onError: (err: unknown) => {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'No se pudo vincular el médico.',
      );
    },
  });

  const createScheduleMutation = useMutation({
    mutationFn: () =>
      schedulesApi.createSchedule({
        doctorId: schDoctorId,
        dayOfWeek: schDay,
        startTime: schStart,
        endTime: schEnd,
        slotDurationMinutes: schDuration,
        consultorio: schConsultorio.trim(),
      }),
    onSuccess: async () => {
      setErrorMsg(null);
      mostrar('Turno semanal registrado', { tone: 'success' });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'schedules'] });
    },
    onError: (err: unknown) => {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'No se pudo registrar el turno.',
      );
    },
  });

  const blockMutation = useMutation({
    mutationFn: () =>
      schedulesApi.blockSchedule({
        doctorId: blockDoctorId,
        date: blockDate,
        reason: blockReason.trim(),
      }),
    onSuccess: (res) => {
      setErrorMsg(null);
      setBlockReason('');
      mostrar('Agenda bloqueada', {
        description: `${res.message} (${res.affectedAppointmentsCount} cita(s) afectada(s)).`,
        tone: 'success',
      });
    },
    onError: (err: unknown) => {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'No se pudo bloquear la agenda.',
      );
    },
  });

  const unblockMutation = useMutation({
    mutationFn: () => schedulesApi.unblockSchedule(blockDoctorId, blockDate),
    onSuccess: () => {
      setErrorMsg(null);
      mostrar('Bloqueo levantado', { tone: 'success' });
    },
    onError: (err: unknown) => {
      setErrorMsg(err instanceof ApiError ? err.message : 'No se pudo desbloquear la agenda.');
    },
  });

  return (
    <div className="stack">
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <span className="page-header__eyebrow">Gestión de Oferta Asistencial</span>
          <h1>Programación Médica, Especialidades y Agendas</h1>
          <p className="page-header__desc">
            Gestión de especialidades, vinculación de médicos (CMP), configuración de turnos
            semanales y bloqueos por fuerza mayor.
          </p>
        </div>
      </header>

      <div className="tab-bar" role="tablist" aria-label="Secciones de programación médica">
        <button
          type="button"
          role="tab"
          className="tab-btn"
          aria-selected={tab === 'specialties'}
          onClick={() => {
            setTab('specialties');
            setErrorMsg(null);
          }}
        >
          Especialidades
        </button>
        <button
          type="button"
          role="tab"
          className="tab-btn"
          aria-selected={tab === 'doctors'}
          onClick={() => {
            setTab('doctors');
            setErrorMsg(null);
          }}
        >
          <UsersIcon size={15} />
          <span>Médicos</span>
        </button>
        <button
          type="button"
          role="tab"
          className="tab-btn"
          aria-selected={tab === 'schedules'}
          onClick={() => {
            setTab('schedules');
            setErrorMsg(null);
          }}
        >
          <CalendarIcon size={15} />
          <span>Agendas y Bloqueos</span>
        </button>
      </div>

      {errorMsg ? (
        <div role="alert" className="alert alert--error">
          <AlertCircleIcon size={18} />
          <div>{errorMsg}</div>
        </div>
      ) : null}

      {tab === 'specialties' ? (
        <div className="stack">
          <section className="card stack">
            <h2 style={{ margin: 0 }}>Nueva especialidad</h2>
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                createSpecMutation.mutate();
              }}
            >
              <div className="form-grid">
                <Field id="spec-code" label="Código" required>
                  <Input
                    id="spec-code"
                    value={specCode}
                    onChange={(e) => setSpecCode(e.target.value)}
                    placeholder="Ej. CARDIO"
                    required
                  />
                </Field>
                <Field id="spec-name" label="Nombre" required>
                  <Input
                    id="spec-name"
                    value={specName}
                    onChange={(e) => setSpecName(e.target.value)}
                    placeholder="Ej. Cardiología"
                    required
                  />
                </Field>
                <Field id="spec-desc" label="Descripción" required>
                  <Input
                    id="spec-desc"
                    value={specDesc}
                    onChange={(e) => setSpecDesc(e.target.value)}
                    placeholder="Atención de patologías cardiovasculares"
                    required
                  />
                </Field>
              </div>
              <div className="row row--end">
                <Button type="submit" variant="primary" loading={createSpecMutation.isPending}>
                  Crear especialidad
                </Button>
              </div>
            </form>
          </section>

          {specialtiesQuery.isPending ? (
            <Skeleton height="5rem" label="Cargando especialidades" />
          ) : specialtiesQuery.data && specialtiesQuery.data.length > 0 ? (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Código</th>
                    <th>Nombre</th>
                    <th>Estado</th>
                    <th>Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {specialtiesQuery.data.map((s) => (
                    <tr key={s.id}>
                      <td className="mono">{s.code}</td>
                      <td>
                        <strong>{s.name}</strong>
                        <div className="xs muted">{s.description}</div>
                      </td>
                      <td>
                        <span className={s.active ? 'badge badge--success' : 'badge'}>
                          {s.active ? <CheckCircleIcon size={13} /> : null}
                          <span>{s.active ? 'Activa' : 'Inactiva'}</span>
                        </span>
                      </td>
                      <td>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          loading={toggleSpecMutation.isPending}
                          onClick={() => toggleSpecMutation.mutate({ id: s.id, active: !s.active })}
                        >
                          {s.active ? 'Desactivar' : 'Activar'}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              illustration="documents"
              title="Sin especialidades"
              description="Registre la primera especialidad médica."
            />
          )}
        </div>
      ) : null}

      {tab === 'doctors' ? (
        <div className="stack">
          <section className="card stack">
            <h2 style={{ margin: 0 }}>Vincular médico</h2>
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                registerDoctorMutation.mutate();
              }}
            >
              <div className="form-grid">
                <Field id="doc-user-id" label="ID de usuario (UUID)" required>
                  <Input
                    id="doc-user-id"
                    value={docUserId}
                    onChange={(e) => setDocUserId(e.target.value)}
                    placeholder="UUID de usuario con rol MEDICO"
                    required
                  />
                </Field>
                <Field id="doc-spec-id" label="Especialidad" required>
                  <select
                    id="doc-spec-id"
                    className="select"
                    value={docSpecialtyId}
                    onChange={(e) => setDocSpecialtyId(e.target.value)}
                    required
                  >
                    <option value="">Seleccione…</option>
                    {(specialtiesQuery.data ?? []).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.code})
                      </option>
                    ))}
                  </select>
                </Field>
                <Field id="doc-cmp" label="CMP" required>
                  <Input
                    id="doc-cmp"
                    value={docCmp}
                    onChange={(e) => setDocCmp(e.target.value)}
                    placeholder="Ej. CMP-45812"
                    required
                  />
                </Field>
                <Field id="doc-rne" label="RNE (opcional)">
                  <Input id="doc-rne" value={docRne} onChange={(e) => setDocRne(e.target.value)} />
                </Field>
              </div>
              <div className="row row--end">
                <Button type="submit" variant="primary" loading={registerDoctorMutation.isPending}>
                  Vincular médico
                </Button>
              </div>
            </form>
          </section>

          {doctorsQuery.isPending ? (
            <Skeleton height="5rem" label="Cargando médicos" />
          ) : doctorsQuery.data && doctorsQuery.data.length > 0 ? (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Médico</th>
                    <th>CMP / RNE</th>
                    <th>Especialidad</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {doctorsQuery.data.map((d) => (
                    <tr key={d.id}>
                      <td>
                        <strong>{d.fullName}</strong>
                      </td>
                      <td className="mono">
                        {d.cmpNumber}
                        {d.rneNumber ? ` · ${d.rneNumber}` : ''}
                      </td>
                      <td>{d.specialtyName}</td>
                      <td>
                        <span className={d.active ? 'badge badge--success' : 'badge'}>
                          {d.active ? <CheckCircleIcon size={13} /> : null}
                          <span>{d.active ? 'Activo' : 'Inactivo'}</span>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              illustration="documents"
              title="Sin médicos vinculados"
              description="Vincule un usuario médico con su CMP."
            />
          )}
        </div>
      ) : null}

      {tab === 'schedules' ? (
        <div className="stack">
          <section className="card stack">
            <h2 style={{ margin: 0 }}>Configurar turno semanal</h2>
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                createScheduleMutation.mutate();
              }}
            >
              <div className="form-grid">
                <Field id="sch-doctor" label="Médico" required>
                  <select
                    id="sch-doctor"
                    className="select"
                    value={schDoctorId}
                    onChange={(e) => setSchDoctorId(e.target.value)}
                    required
                  >
                    <option value="">Seleccione…</option>
                    {(doctorsQuery.data ?? []).map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.fullName} ({d.cmpNumber})
                      </option>
                    ))}
                  </select>
                </Field>
                <Field id="sch-day" label="Día" required>
                  <select
                    id="sch-day"
                    className="select"
                    value={schDay}
                    onChange={(e) => setSchDay(Number(e.target.value))}
                  >
                    {DIAS_SEMANA.map((d) => (
                      <option key={d.value} value={d.value}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field id="sch-start" label="Inicio (HH:mm)" required>
                  <Input
                    id="sch-start"
                    value={schStart}
                    onChange={(e) => setSchStart(e.target.value)}
                    required
                  />
                </Field>
                <Field id="sch-end" label="Fin (HH:mm)" required>
                  <Input
                    id="sch-end"
                    value={schEnd}
                    onChange={(e) => setSchEnd(e.target.value)}
                    required
                  />
                </Field>
                <Field id="sch-duration" label="Minutos/cupo" required>
                  <Input
                    id="sch-duration"
                    type="number"
                    min={5}
                    max={120}
                    value={schDuration}
                    onChange={(e) => setSchDuration(Number(e.target.value))}
                    required
                  />
                </Field>
                <Field id="sch-consultorio" label="Consultorio" required>
                  <Input
                    id="sch-consultorio"
                    value={schConsultorio}
                    onChange={(e) => setSchConsultorio(e.target.value)}
                    required
                  />
                </Field>
              </div>
              <div className="row row--end">
                <Button type="submit" variant="primary" loading={createScheduleMutation.isPending}>
                  Guardar turno semanal
                </Button>
              </div>
            </form>
          </section>

          <section className="card stack">
            <h2 style={{ margin: 0 }}>Bloqueo y desbloqueo por fuerza mayor</h2>
            <div className="form-grid">
              <Field id="block-doctor" label="Médico" required>
                <select
                  id="block-doctor"
                  className="select"
                  value={blockDoctorId}
                  onChange={(e) => setBlockDoctorId(e.target.value)}
                >
                  <option value="">Seleccione…</option>
                  {(doctorsQuery.data ?? []).map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.fullName} ({d.cmpNumber})
                    </option>
                  ))}
                </select>
              </Field>
              <Field id="block-date" label="Fecha (YYYY-MM-DD)" required>
                <Input
                  id="block-date"
                  type="date"
                  value={blockDate}
                  onChange={(e) => setBlockDate(e.target.value)}
                />
              </Field>
              <Field id="block-reason" label="Motivo de bloqueo">
                <Input
                  id="block-reason"
                  value={blockReason}
                  onChange={(e) => setBlockReason(e.target.value)}
                  placeholder="Ej. Licencia médica de emergencia"
                />
              </Field>
            </div>
            <div className="row row--end">
              <Button
                type="button"
                variant="secondary"
                disabled={!blockDoctorId || !blockDate}
                loading={unblockMutation.isPending}
                onClick={() => unblockMutation.mutate()}
              >
                Desbloquear fecha
              </Button>
              <Button
                type="button"
                variant="danger"
                disabled={!blockDoctorId || !blockDate || blockReason.trim().length < 5}
                loading={blockMutation.isPending}
                onClick={() => blockMutation.mutate()}
              >
                Bloquear agenda del día
              </Button>
            </div>
          </section>

          {schedulesQuery.isPending ? (
            <Skeleton height="5rem" label="Cargando agendas semanales" />
          ) : schedulesQuery.data && schedulesQuery.data.length > 0 ? (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Médico</th>
                    <th>Especialidad</th>
                    <th>Día / Horario</th>
                    <th>Consultorio</th>
                  </tr>
                </thead>
                <tbody>
                  {schedulesQuery.data.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <strong>{s.doctorName}</strong>{' '}
                        <span className="xs muted mono">({s.cmpNumber})</span>
                      </td>
                      <td>{s.specialtyName}</td>
                      <td className="tabular-nums">
                        {DIAS_SEMANA.find((d) => d.value === s.dayOfWeek)?.label ?? s.dayOfWeek} ·{' '}
                        {s.startTime}–{s.endTime} ({s.slotDurationMinutes} min)
                      </td>
                      <td>{s.consultorio}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              illustration="calendar"
              title="Sin turnos configurados"
              description="Configure un turno semanal para habilitar cupos."
            />
          )}
        </div>
      ) : null}
    </div>
  );
}
