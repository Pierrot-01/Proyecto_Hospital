import { useEffect, useState } from 'react';
import type { DiagnosticResultItem } from '@hhrh/contracts';
import { Button } from '../../../shared/ui/button';
import { Dialog } from '../../../shared/ui/dialog';
import { AlertCircleIcon } from '../../../shared/ui/icons';

export interface RejectObservationDialogProps {
  study: DiagnosticResultItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (reason: string) => void;
  loading?: boolean;
  error?: string | null;
}

export function RejectObservationDialog({
  study,
  open,
  onOpenChange,
  onConfirm,
  loading = false,
  error = null,
}: RejectObservationDialogProps): React.JSX.Element {
  const [reason, setReason] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setReason('');
      setLocalError(null);
    }
  }, [open]);

  const handleSubmit = (e: React.FormEvent): void => {
    e.preventDefault();
    const trimmed = reason.trim();
    if (trimmed.length < 10) {
      setLocalError('El motivo de devolución debe tener al menos 10 caracteres.');
      return;
    }
    if (trimmed.length > 500) {
      setLocalError('El motivo de devolución no puede superar los 500 caracteres.');
      return;
    }
    setLocalError(null);
    onConfirm(trimmed);
  };

  const mensajeError = error ?? localError;

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Devolver para corrección"
      description={
        study
          ? `${study.examName} (${study.examCode}) · Versión revisada v${study.version}. El estudio permanecerá bloqueado para el paciente hasta ser corregido y aprobado.`
          : undefined
      }
    >
      <form onSubmit={handleSubmit} className="stack" noValidate>
        <div className="field">
          <label htmlFor="reject-reason-textarea" className="field__label">
            Motivo técnico de devolución <span className="field__required">*</span>
          </label>
          <textarea
            id="reject-reason-textarea"
            className="textarea"
            rows={4}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            disabled={loading}
            placeholder="Describa con precisión la observación técnica a corregir (mínimo 10 caracteres)."
            aria-invalid={mensajeError ? true : undefined}
            aria-describedby="reject-reason-hint"
            maxLength={500}
          />
          <span id="reject-reason-hint" className="field__hint">
            {reason.trim().length}/500 caracteres (mínimo 10). Este motivo es interno y nunca se
            expone al paciente.
          </span>
        </div>

        {mensajeError ? (
          <div role="alert" className="alert alert--error">
            <AlertCircleIcon size={18} />
            <div>{mensajeError}</div>
          </div>
        ) : null}

        <div className="row row--end">
          <Button type="submit" variant="danger" loading={loading}>
            Confirmar devolución para corrección
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
