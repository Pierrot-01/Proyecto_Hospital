import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { AppointmentResponse, AppointmentTicket as TicketData } from '@hhrh/contracts';
import { appointmentsApi } from '../api/appointments.api';
import { AppointmentTicket } from '../components/appointment-ticket';
import { Button } from '../../../shared/ui/button';
import { Dialog } from '../../../shared/ui/dialog';
import { EmptyState } from '../../../shared/ui/empty-state';
import { Field } from '../../../shared/ui/field';
import {
  AlertCircleIcon,
  CalendarIcon,
  CalendarPlusIcon,
  CheckCircleIcon,
  ClockIcon,
  FileTextIcon,
  LockIcon,
  MapPinIcon,
} from '../../../shared/ui/icons';
import { Input } from '../../../shared/ui/input';
import { Skeleton } from '../../../shared/ui/skeleton';
import { ApiError } from '../../../shared/lib/http-client';
import { HOSPITAL } from '../../../shared/config/hospital';
import { conMayusculaInicial, estadoVisible, fechaHospital, horaHospital, ordenarCitas } from '../lib/estado-cita';

export function MyAppointmentsPage(): React.JSX.Element {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [selectedTicket, setSelectedTicket] = useState<TicketData | null>(null);
  const [appointmentToCancel, setAppointmentToCancel] = useState<AppointmentResponse | null>(null);
  const [cancellationReason, setCancellationReason] = useState<string>('');
  const [cancellationError, setCancellationError] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['appointments'],
    queryFn: ({ signal }) => appointmentsApi.list({}, signal),
  });

  const cancelMutation = useMutation({
    mutationFn: (variables: { appointmentId: string; reason: string }) =>
      appointmentsApi.cancel(variables.appointmentId, { reason: variables.reason }),
    onSuccess: async () => {
      setAppointmentToCancel(null);
      setCancellationReason('');
      setCancellationError(null);
      await queryClient.invalidateQueries({ queryKey: ['appointments'] });
      await queryClient.invalidateQueries({ queryKey: ['availability'] });
    },
    onError: (err: unknown) => {
      const msg =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'No se pudo cancelar la cita.';
      setCancellationError(msg);
    },
  });

  const handleOpenTicket = async (appointmentId: string): Promise<void> => {
    try {
      const ticket = await appointmentsApi.getTicket(appointmentId);
      setSelectedTicket(ticket);
    } catch {
      // Ignorar o mostrar alerta
    }
  };

  const handleConfirmCancel = (e: React.FormEvent): void => {
    e.preventDefault();
    if (!appointmentToCancel) return;
    if (cancellationReason.trim().length < 5) {
      setCancellationError('Debe ingresar un motivo de al menos 5 caracteres.');
      return;
    }
    void cancelMutation.mutateAsync({
      appointmentId: appointmentToCancel.id,
      reason: cancellationReason.trim(),
    });
  };

  if (selectedTicket) {
    return (
      <div className="stack">
        <AppointmentTicket ticket={selectedTicket} onClose={() => setSelectedTicket(null)} />
      </div>
    );
  }

  return (
    <div className="stack">
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <span className="page-header__eyebrow">Atención ambulatoria</span>
          <h1>Mis citas médicas</h1>
          <p className="page-header__desc">
            Revise sus consultas programadas, descargue su comprobante o reprograme con
            anticipación.
          </p>
        </div>
        <div className="page-header__actions">
          <Button variant="primary" onClick={() => void navigate('/app/appointments/book')}>
            <CalendarPlusIcon size={17} />
            <span>Reservar nueva cita</span>
          </Button>
        </div>
      </header>

      {isLoading ? (
        <div className="card stack">
          <Skeleton height="4.5rem" label="Cargando sus citas médicas" />
          <Skeleton height="4.5rem" label="Cargando sus citas médicas" />
        </div>
      ) : null}

      {!isLoading && (!data || data.items.length === 0) ? (
        <EmptyState
          illustration="calendar"
          title="No tiene citas programadas"
          description="Cuando reserve una consulta médica, aparecerá aquí con su fecha, consultorio y boleta."
          action={
            <Button variant="primary" onClick={() => void navigate('/app/appointments/book')}>
              <CalendarPlusIcon size={17} />
              <span>Consultar Disponibilidad de Cupos</span>
            </Button>
          }
        />
      ) : null}

      {!isLoading && data && data.items.length > 0 ? (
        <div className="stack">
          <p className="small muted" style={{ margin: 0 }}>
            Puede cancelar una cita aquí hasta 24 horas antes. Después, la cancelación se hace en
            la ventanilla de Admisión o al {HOSPITAL.telefonoCitas}.
          </p>
          {ordenarCitas(data.items).map((cita) => {
            const fechaLegible = conMayusculaInicial(fechaHospital(cita.dateTime));
            const hora = horaHospital(cita.dateTime);
            const estado = estadoVisible(cita);
            const esActiva = estado.vigente;

            return (
              <article
                key={cita.id}
                className={`card appointment-card${esActiva ? ' appointment-card--active' : ''}`}
              >
                <div className="stack stack--tight">
                  <div className="row" style={{ gap: 'var(--space-2)' }}>
                    <h2 style={{ margin: 0, fontSize: 'var(--text-lg)' }}>
                      {cita.specialtyName}
                    </h2>
                    <span className={esActiva ? 'badge badge--success' : 'badge'}>
                      {esActiva ? <CheckCircleIcon size={13} /> : null}
                      <span>{estado.etiqueta}</span>
                    </span>
                  </div>

                  <p className="small muted" style={{ margin: 0 }}>
                    {cita.doctorName}
                  </p>

                  <div className="appointment-meta">
                    <span className="appointment-meta__item">
                      <CalendarIcon size={15} />
                      <span>{fechaLegible}</span>
                    </span>
                    <span className="appointment-meta__item tabular-nums">
                      <ClockIcon size={15} />
                      <span>{hora}</span>
                    </span>
                    <span className="appointment-meta__item">
                      <MapPinIcon size={15} />
                      <span>{cita.consultorio}</span>
                    </span>
                  </div>
                </div>

                <div className="row" style={{ gap: 'var(--space-2)' }}>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void handleOpenTicket(cita.id)}
                  >
                    <FileTextIcon size={15} />
                    <span>Boleta</span>
                  </Button>

                  {esActiva ? (
                    cita.canCancel ? (
                      <Button
                        variant="danger-outline"
                        size="sm"
                        onClick={() => {
                          setAppointmentToCancel(cita);
                          setCancellationError(null);
                        }}
                      >
                        Cancelar
                      </Button>
                    ) : (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled
                        title="Faltan menos de 24 horas: la cancelación se hace en la ventanilla de Admisión."
                      >
                        <LockIcon size={14} />
                        <span>Cancelar en Admisión</span>
                      </Button>
                    )
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      ) : null}

      <Dialog
        open={appointmentToCancel !== null}
        onOpenChange={(open) => {
          if (!open) {
            setAppointmentToCancel(null);
            setCancellationReason('');
            setCancellationError(null);
          }
        }}
        title="Cancelar Cita Médica"
        description="Al cancelar la cita, el cupo quedará disponible de inmediato para otro paciente."
      >
        <form onSubmit={handleConfirmCancel} className="stack">
          {appointmentToCancel ? (
            <p className="small" style={{ margin: 0 }}>
              ¿Está seguro de cancelar su cita de{' '}
              <strong>{appointmentToCancel.specialtyName}</strong> con{' '}
              <strong>{appointmentToCancel.doctorName}</strong>?
            </p>
          ) : null}

          <Field id="cancel-reason" label="Motivo de la cancelación" required>
            <Input
              id="cancel-reason"
              type="text"
              placeholder="Ej. Imposibilidad de transporte o reprogramación"
              value={cancellationReason}
              onChange={(e) => setCancellationReason(e.target.value)}
              disabled={cancelMutation.isPending}
            />
          </Field>

          {cancellationError ? (
            <div role="alert" className="alert alert--error">
              <AlertCircleIcon size={18} />
              <div>{cancellationError}</div>
            </div>
          ) : null}

          <div className="row row--end">
            <Button type="submit" variant="danger" loading={cancelMutation.isPending}>
              Confirmar Cancelación
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
