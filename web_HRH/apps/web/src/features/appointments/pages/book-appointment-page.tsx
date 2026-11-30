import React, { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { AvailableSlot, AppointmentTicket as TicketData } from '@hhrh/contracts';
import { appointmentsApi } from '../api/appointments.api';
import { AvailabilityCalendar } from '../components/availability-calendar';
import { BookingDialog } from '../components/booking-dialog';
import { AppointmentTicket } from '../components/appointment-ticket';
import { SpecialtyFilter, type SpecialtyOption } from '../components/specialty-filter';
import { CheckCircleIcon } from '../../../shared/ui/icons';
import { ApiError } from '../../../shared/lib/http-client';
import { HOSPITAL } from '../../../shared/config/hospital';

function esConsultorio(nombre: string): boolean {
  const especialidad = nombre.trim().toLocaleLowerCase('es');
  return especialidad !== 'radiología' && especialidad !== 'patología clínica';
}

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

  // Cupos de todas las especialidades: alimenta los contadores del filtro. Con «Todas»
  // seleccionada comparte la misma entrada de caché que la consulta principal.
  const { data: todos, isLoading: cargandoTodos } = useQuery({
    queryKey: ['availability', ''],
    queryFn: ({ signal }) =>
      appointmentsApi.getAvailability({ dateFrom: today, dateTo: nextWeek }, signal),
  });

  // Catálogo de especialidades activas: el filtro las muestra aunque no tengan cupos.
  const { data: catalogo } = useQuery({
    queryKey: ['specialties', 'activas'],
    queryFn: ({ signal }) => appointmentsApi.listSpecialties(signal),
    staleTime: 5 * 60_000,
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

  const specialties = useMemo<SpecialtyOption[]>(() => {
    const opciones = new Map<string, SpecialtyOption>();
    for (const esp of catalogo ?? []) {
      if (esp.active) opciones.set(esp.id, { id: esp.id, name: esp.name, slots: 0 });
    }
    for (const slot of todos?.slots ?? []) {
      const actual = opciones.get(slot.specialtyId);
      if (actual) actual.slots += 1;
      else opciones.set(slot.specialtyId, { id: slot.specialtyId, name: slot.specialtyName, slots: 1 });
    }
    return Array.from(opciones.values()).filter((opcion) => esConsultorio(opcion.name));
  }, [catalogo, todos?.slots]);

  const nombreSeleccionada = specialties.find((s) => s.id === selectedSpecialty)?.name;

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

      <SpecialtyFilter
        options={specialties}
        totalSlots={specialties.reduce((total, opcion) => total + opcion.slots, 0)}
        selectedId={selectedSpecialty}
        onSelect={(id) => {
          setSelectedSpecialty(id);
          setSelectedSlot(null);
        }}
        loading={cargandoTodos}
      />

      <section className="stack" aria-labelledby="availability-heading">
        <h2 id="availability-heading" style={{ margin: 0, fontSize: 'var(--text-lg)' }}>
          Paso 2 · Horarios {nombreSeleccionada ? `de ${nombreSeleccionada}` : 'disponibles'}
          <span className="availability-heading__range"> (próximos 14 días)</span>
        </h2>

        <AvailabilityCalendar
          slots={data?.slots.filter((slot) => esConsultorio(slot.specialtyName)) ?? []}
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
