import type { AccessiblePatientContext } from '@hhrh/contracts';
import { CheckCircleIcon, UserCheckIcon } from '../../../shared/ui/icons';

export interface DependentSwitcherProps {
  contexts: AccessiblePatientContext[];
  selectedPatientId: string;
  onSelect: (patientId: string) => void;
}

export function DependentSwitcher({
  contexts,
  selectedPatientId,
  onSelect,
}: DependentSwitcherProps): React.JSX.Element | null {
  if (contexts.length === 0) return null;

  const selected = contexts.find((c) => c.patientId === selectedPatientId) ?? contexts[0];

  return (
    <div className="card row row--between" style={{ alignItems: 'flex-end' }}>
      <div className="field" style={{ minWidth: 240, flex: '1 1 280px' }}>
        <label htmlFor="dependent-switcher-select" className="field__label">
          Expediente a consultar
        </label>
        <select
          id="dependent-switcher-select"
          className="select"
          value={selected?.patientId ?? ''}
          onChange={(e) => onSelect(e.target.value)}
        >
          {contexts.map((ctx) => (
            <option key={ctx.patientId} value={ctx.patientId}>
              {ctx.fullName} (DNI {ctx.documentNumber}) —{' '}
              {ctx.relation === 'TITULAR' ? 'Mis resultados' : 'Representado (alcance RESULTADOS)'}
            </option>
          ))}
        </select>
      </div>

      {selected ? (
        <div
          className="stack stack--tight"
          style={{ alignItems: 'flex-end', justifyContent: 'center', minHeight: 44 }}
        >
          <span
            className={
              selected.relation === 'TITULAR' ? 'badge badge--success' : 'badge badge--info'
            }
          >
            {selected.relation === 'TITULAR' ? (
              <CheckCircleIcon size={13} />
            ) : (
              <UserCheckIcon size={13} />
            )}
            <span>{selected.relation === 'TITULAR' ? 'Titular' : 'Representación vigente'}</span>
          </span>
          {selected.endsAt ? (
            <span className="xs muted">
              Vigencia hasta {new Date(selected.endsAt).toLocaleDateString('es-PE')}
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
