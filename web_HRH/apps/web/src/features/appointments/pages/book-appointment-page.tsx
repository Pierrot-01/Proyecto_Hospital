import React, { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { AvailableSlot, AppointmentTicket as TicketData } from '@hhrh/contracts';
import { appointmentsApi } from '../api/appointments.api';
import { AvailabilityCalendar } from '../components/availability-calendar';
import { BookingDialog } from '../components/booking-dialog';
import { AppointmentTicket } from '../components/appointment-ticket';
import { Button } from '../../../shared/ui/button';
import { CheckCircleIcon } from '../../../shared/ui/icons';
import { ApiError } from '../../../shared/lib/http-client';
import { HOSPITAL } from '../../../shared/config/hospital';

export function BookAppointmentPage(): React.JSX.Element {
  const queryClient = useQueryClient();
  const [selectedSpecialty, setSelectedSpecialty] = useState<string>('');
  const [selectedSlot, setSelectedSlot] = useState<AvailableSlot | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState<boolean>(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [confirmedTicket, setConfirmedTicket] = useState<TicketData | null>(null);

  const today = new Date().toISOString().split('T')[0] ?? '';
  const nextWeek = new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString().split('T')[0] ?? '';

  const { data, isLoading } = useQuery({
    queryKey: ['availability', selectedSpecialty],
    queryFn: ({ signal }) =>
      appointmentsApi.getAvailability(
        {
          specialtyId: selectedSpecialty || undefined,
          dateFrom: today,
          dateTo: nextWeek,
        },
        signal,
      ),
  });

  const bookMutation = useMutation({
    mutationFn: (variables: { slot: AvailableSlot; patientId?: string | undefined }) =>
      appointmentsApi.book({
        patientId: variables.patientId,
        doctorId: variables.slot.doctorId,
        specialtyId: variables.slot.specialtyId,
        dateTime: variables.slot.dateTime,
        bookingChannel: 'WEB',
      }),
    onSuccess: async (res) => {
      setIsDialogOpen(false);
      setBookingError(null);
      await queryClient.invalidateQueries({ queryKey: ['availability'] });
      await queryClient.invalidateQueries({ queryKey: ['appointments'] });

      try {
        const ticket = await appointmentsApi.getTicket(res.id);
        setConfirmedTicket(ticket);
      } catch {
        // En caso de que falle la carga directa del ticket, mantenemos estado informativo
      }
    },
    onError: (err: unknown) => {
      const msg =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'No se pudo completar la reserva de la cita.';
      setBookingError(msg);
    },
  });

  const specialties = useMemo(() => {
    const map = new Map<string, string>();
    for (const slot of data?.slots ?? []) {
      if (!map.has(slot.specialtyId)) {
        map.set(slot.specialtyId, slot.specialtyName);
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [data?.slots]);

  const handleSelectSlot = (slot: AvailableSlot): void => {
    setSelectedSlot(slot);
    setBookingError(null);
    setIsDialogOpen(true);
  };

  const handleConfirmBooking = async (patientId?: string): Promise<void> => {
    if (!selectedSlot) return;
    await bookMutation.mutateAsync({ slot: selectedSlot, patientId });
  };

  if (confirmedTicket) {
    return (
      <div className="stack">
        <div className="alert alert--success" role="status">
          <CheckCircleIcon size={20} />
          <div>
            <strong>Cita reservada con éxito.</strong> Su turno ha sido registrado en el{' '}
            {HOSPITAL.nombre}. Puede imprimir o guardar su comprobante a
            continuación.
          </div>
        </div>

        <AppointmentTicket
          ticket={confirmedTicket}
          onClose={() => {
            setConfirmedTicket(null);
            setSelectedSlot(null);
          }}
        />
      </div>
    );
  }

  return (
    <div className="stack">
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <span className="page-header__eyebrow">{HOSPITAL.nombre}</span>
          <h1>Reserva de Citas Médicas</h1>
          <p className="page-header__desc">
            Elija una especialidad y seleccione el horario disponible que mejor se adapte a usted.
          </p>
        </div>
      </header>

      <section className="card stack stack--tight" aria-labelledby="specialty-filter-heading">
        <h2 id="specialty-filter-heading" style={{ margin: 0, fontSize: 'var(--text-base)' }}>
          1. Filtrar por especialidad médica
        </h2>
        <div className="row" role="group" aria-label="Especialidades disponibles">
          <Button
            variant={selectedSpecialty === '' ? 'primary' : 'secondary'}
            size="sm"
            aria-pressed={selectedSpecialty === ''}
            onClick={() => setSelectedSpecialty('')}
          >
            Todas las especialidades
          </Button>
          {specialties.map((spec) => (
            <Button
              key={spec.id}
              variant={selectedSpecialty === spec.id ? 'primary' : 'secondary'}
              size="sm"
              aria-pressed={selectedSpecialty === spec.id}
              onClick={() => setSelectedSpecialty(spec.id)}
            >
              {spec.name}
            </Button>
          ))}
        </div>
      </section>

      <section className="stack" aria-labelledby="availability-heading">
        <h2 id="availability-heading" style={{ margin: 0, fontSize: 'var(--text-lg)' }}>
          2. Horarios y médicos disponibles (próximos 14 días)
        </h2>

        <AvailabilityCalendar
          slots={data?.slots ?? []}
          selectedSlot={selectedSlot}
          onSelectSlot={handleSelectSlot}
          loading={isLoading}
        />
      </section>

      <BookingDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        slot={selectedSlot}
        onConfirm={handleConfirmBooking}
        loading={bookMutation.isPending}
        error={bookingError}
      />
    </div>
  );
}
