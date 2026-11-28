import React, { useState } from 'react';
import type { AvailableSlot } from '@hhrh/contracts';
import { Dialog } from '../../../shared/ui/dialog';
import { Button } from '../../../shared/ui/button';
import { Field } from '../../../shared/ui/field';
import { AlertCircleIcon } from '../../../shared/ui/icons';

export interface RepresentadoOpcion {
  patientId: string;
  fullName: string;
  documentNumber: string;
}

export interface BookingDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  slot: AvailableSlot | null;
  representados?: RepresentadoOpcion[];
  onConfirm: (patientId?: string) => Promise<void>;
  loading?: boolean;
  error?: string | null;
}

export function BookingDialog({
  open,
  onOpenChange,
  slot,
  representados = [],
  onConfirm,
  loading = false,
  error = null,
}: BookingDialogProps): React.JSX.Element {
  const [selectedPatientId, setSelectedPatientId] = useState<string>('SELF');

  if (!slot) {
    return <></>;
  }

  const hora = slot.dateTime.split('T')[1]?.substring(0, 5) ?? '';
  const fechaLegible = new Date(slot.dateTime).toLocaleDateString('es-PE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const handleSubmit = (e: React.FormEvent): void => {
    e.preventDefault();
    const patientId = selectedPatientId === 'SELF' ? undefined : selectedPatientId;
    void onConfirm(patientId);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Confirmación de Reserva de Cita Médica"
      description="Verifique los datos de la consulta antes de confirmar su turno."
    >
      <form onSubmit={handleSubmit} className="stack">
        <div className="card card--subtle">
          <dl className="kv-list">
            <dt>Especialidad</dt>
            <dd>
              <strong>{slot.specialtyName}</strong>
            </dd>

            <dt>Médico</dt>
            <dd>
              {slot.doctorName} <span className="mono muted">({slot.cmpNumber})</span>
            </dd>

            <dt>Fecha</dt>
            <dd style={{ textTransform: 'capitalize' }}>{fechaLegible}</dd>

            <dt>Hora</dt>
            <dd className="tabular-nums">
              {hora} ({slot.durationMinutes} min)
            </dd>

            <dt>Ubicación</dt>
            <dd>{slot.consultorio}</dd>
          </dl>
        </div>

        {representados.length > 0 ? (
          <Field id="patient-selector" label="¿Para quién es la cita?">
            <select
              id="patient-selector"
              className="select"
              value={selectedPatientId}
              onChange={(e) => setSelectedPatientId(e.target.value)}
              disabled={loading}
            >
              <option value="SELF">Para mí (Titular)</option>
              {representados.map((rep) => (
                <option key={rep.patientId} value={rep.patientId}>
                  Para mi representado: {rep.fullName} ({rep.documentNumber})
                </option>
              ))}
            </select>
          </Field>
        ) : null}

        {error ? (
          <div role="alert" className="alert alert--error">
            <AlertCircleIcon size={18} />
            <div>{error}</div>
          </div>
        ) : null}

        <div className="row row--end">
          <Button type="submit" variant="primary" loading={loading}>
            Confirmar Reserva
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
