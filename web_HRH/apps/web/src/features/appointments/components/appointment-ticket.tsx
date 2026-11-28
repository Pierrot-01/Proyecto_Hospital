import React from 'react';
import type { AppointmentTicket as TicketData } from '@hhrh/contracts';
import { Button } from '../../../shared/ui/button';
import { HospitalMarkIcon, PrinterIcon } from '../../../shared/ui/icons';

export interface AppointmentTicketProps {
  ticket: TicketData;
  onClose?: () => void;
}

export function AppointmentTicket({
  ticket,
  onClose,
}: AppointmentTicketProps): React.JSX.Element {
  const handlePrint = (): void => {
    window.print();
  };

  return (
    <div className="stack" style={{ maxWidth: 580, margin: '0 auto', width: '100%' }}>
      <div className="card ticket-sheet print-area stack">
        <div
          className="stack stack--tight"
          style={{
            textAlign: 'center',
            justifyItems: 'center',
            borderBottom: '1px dashed var(--color-border-strong)',
            paddingBottom: 'var(--space-4)',
          }}
        >
          <span
            aria-hidden="true"
            style={{
              width: 40,
              height: 40,
              borderRadius: 'var(--radius-md)',
              background: 'var(--color-primary-900)',
              color: '#ffffff',
              display: 'grid',
              placeItems: 'center',
            }}
          >
            <HospitalMarkIcon size={20} />
          </span>
          <h2 style={{ margin: 0, fontSize: 'var(--text-lg)' }}>{ticket.hospitalName}</h2>
          <p className="xs muted" style={{ margin: 0 }}>
            Comprobante Oficial de Reserva de Cita Médica
          </p>
          <div className="ticket-code">{ticket.ticketCode}</div>
        </div>

        <dl className="kv-list">
          <dt>Paciente</dt>
          <dd>
            <strong>{ticket.patient.fullName}</strong>{' '}
            <span className="mono muted">
              ({ticket.patient.documentType}: {ticket.patient.documentNumber})
            </span>
          </dd>

          <dt>Especialidad</dt>
          <dd>
            <strong>{ticket.doctor.specialty}</strong>
          </dd>

          <dt>Profesional médico</dt>
          <dd>
            <strong>{ticket.doctor.fullName}</strong>{' '}
            <span className="mono muted">({ticket.doctor.cmpNumber})</span>
          </dd>
        </dl>

        <div className="card card--subtle">
          <dl className="kv-list">
            <dt>Fecha</dt>
            <dd>
              <strong>{ticket.schedule.dateFormatted}</strong>
            </dd>

            <dt>Hora</dt>
            <dd className="tabular-nums">
              <strong>{ticket.schedule.timeFormatted}</strong>
            </dd>

            <dt>Consultorio</dt>
            <dd>
              <strong>{ticket.schedule.consultorio}</strong>
            </dd>
          </dl>
        </div>

        <div
          style={{
            borderTop: '1px solid var(--color-border)',
            paddingTop: 'var(--space-3)',
          }}
        >
          <p className="xs" style={{ fontWeight: 700, marginBottom: 'var(--space-2)' }}>
            Indicaciones para su consulta
          </p>
          <ul
            className="xs muted"
            style={{
              paddingLeft: '1.2rem',
              margin: 0,
              display: 'grid',
              gap: 'var(--space-1)',
            }}
          >
            {ticket.instructions.map((inst, idx) => (
              <li key={idx}>{inst}</li>
            ))}
          </ul>
        </div>

        <p className="xs muted" style={{ textAlign: 'center', margin: 0 }}>
          Canal de emisión: {ticket.bookingChannel} · Emitido el{' '}
          {new Date(ticket.issuedAt).toLocaleString('es-PE')}
        </p>
      </div>

      <div className="row row--end no-print">
        {onClose ? (
          <Button variant="secondary" onClick={onClose}>
            Regresar
          </Button>
        ) : null}
        <Button variant="primary" onClick={handlePrint}>
          <PrinterIcon size={16} />
          <span>Imprimir Boleta</span>
        </Button>
      </div>
    </div>
  );
}
