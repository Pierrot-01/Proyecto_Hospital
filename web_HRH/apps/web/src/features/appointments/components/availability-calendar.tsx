import React from 'react';
import type { AvailableSlot } from '@hhrh/contracts';
import { EmptyState } from '../../../shared/ui/empty-state';
import { CalendarIcon, ClockIcon } from '../../../shared/ui/icons';
import { Skeleton } from '../../../shared/ui/skeleton';

export interface AvailabilityCalendarProps {
  slots: AvailableSlot[];
  selectedSlot?: AvailableSlot | null;
  onSelectSlot: (slot: AvailableSlot) => void;
  loading?: boolean;
}

export function AvailabilityCalendar({
  slots,
  selectedSlot,
  onSelectSlot,
  loading = false,
}: AvailabilityCalendarProps): React.JSX.Element {
  if (loading) {
    return (
      <div className="card stack">
        <Skeleton height="1.5rem" width="40%" label="Buscando cupos médicos disponibles" />
        <div className="slot-grid">
          <Skeleton height="4rem" />
          <Skeleton height="4rem" />
          <Skeleton height="4rem" />
          <Skeleton height="4rem" />
        </div>
      </div>
    );
  }

  if (slots.length === 0) {
    return (
      <EmptyState
        illustration="calendar"
        title="Sin cupos disponibles"
        description="No se encontraron horarios libres para la especialidad seleccionada en los próximos 14 días. Pruebe seleccionando otra especialidad."
      />
    );
  }

  const grouped = slots.reduce<Record<string, AvailableSlot[]>>((acc, slot) => {
    const dateKey = slot.dateTime.split('T')[0] ?? 'Fecha';
    if (!acc[dateKey]) {
      acc[dateKey] = [];
    }
    acc[dateKey].push(slot);
    return acc;
  }, {});

  return (
    <div className="stack">
      {Object.entries(grouped).map(([fecha, slotsDelDia]) => {
        const fechaLegible = new Date(`${fecha}T12:00:00Z`).toLocaleDateString('es-PE', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        });

        return (
          <div key={fecha} className="card stack stack--tight">
            <h3
              className="row"
              style={{
                margin: 0,
                textTransform: 'capitalize',
                fontSize: 'var(--text-base)',
                paddingBottom: 'var(--space-2)',
                borderBottom: '1px solid var(--color-border)',
                gap: 'var(--space-2)',
              }}
            >
              <CalendarIcon size={17} />
              <span>{fechaLegible}</span>
            </h3>

            <div
              className="slot-grid"
              role="group"
              aria-label={`Cupos para el ${fechaLegible}`}
            >
              {slotsDelDia.map((slot) => {
                const hora = slot.dateTime.split('T')[1]?.substring(0, 5) ?? '';
                const isSelected =
                  selectedSlot?.dateTime === slot.dateTime &&
                  selectedSlot.doctorId === slot.doctorId;

                return (
                  <button
                    key={`${slot.doctorId}-${slot.dateTime}`}
                    type="button"
                    className={`slot-btn${isSelected ? ' slot-btn--selected' : ''}`}
                    onClick={() => onSelectSlot(slot)}
                    aria-pressed={isSelected}
                    aria-label={`Turno ${hora} con ${slot.doctorName} en ${slot.consultorio}`}
                  >
                    <span className="slot-btn__time row" style={{ gap: '6px' }}>
                      <ClockIcon size={15} />
                      <span>{hora}</span>
                    </span>
                    <span className="slot-btn__sub">{slot.doctorName}</span>
                    <span className="slot-btn__sub">{slot.consultorio}</span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
