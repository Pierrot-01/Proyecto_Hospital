import { useId, useMemo, useState } from 'react';
import { CheckIcon, ChevronDownIcon, SearchIcon } from '../../../shared/ui/icons';

export interface SpecialtyOption {
  id: string;
  name: string;
  /** Cupos libres en el rango consultado. */
  slots: number;
}

export interface SpecialtyFilterProps {
  options: SpecialtyOption[];
  totalSlots: number;
  selectedId: string;
  onSelect: (id: string) => void;
  loading?: boolean;
}

/** Compara sin tildes ni mayúsculas: «cardio» encuentra «Cardiología». */
function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

function textoCupos(cupos: number): string {
  if (cupos === 0) return 'Sin cupos';
  return cupos === 1 ? '1 cupo' : `${cupos} cupos`;
}

/**
 * Filtro de especialidades para la reserva de citas (diseño: Figma «HRA – Rediseño Portal
 * Web», componente «Filtro / Chip especialidad»).
 *
 * Muestra siempre todas las especialidades activas, con sus cupos; las que no tienen cupos se
 * deshabilitan en lugar de ocultarse, para que el paciente sepa que existen.
 */
export function SpecialtyFilter({
  options,
  totalSlots,
  selectedId,
  onSelect,
  loading = false,
}: SpecialtyFilterProps): React.JSX.Element {
  const [busqueda, setBusqueda] = useState('');
  const [verSinCupos, setVerSinCupos] = useState(false);
  const idBusqueda = useId();
  const idResumen = useId();

  const ordenadas = useMemo(
    () =>
      [...options].sort(
        (a, b) =>
          Number(b.slots > 0) - Number(a.slots > 0) || a.name.localeCompare(b.name, 'es'),
      ),
    [options],
  );

  const visibles = useMemo(() => {
    const termino = normalizar(busqueda);
    if (termino === '') return ordenadas;
    return ordenadas.filter((o) => normalizar(o.name).includes(termino));
  }, [busqueda, ordenadas]);

  const conCupos = options.filter((o) => o.slots > 0).length;
  const sinCupos = options.length - conCupos;
  // Al buscar se muestran todas las coincidencias; si no, las sin cupos van plegadas.
  const mostrarSinCupos = verSinCupos || busqueda !== '';
  const chipsVisibles = mostrarSinCupos
    ? visibles
    : visibles.filter((o) => o.slots > 0 || o.id === selectedId);
  const seleccionada = options.find((o) => o.id === selectedId);

  const resumen = loading
    ? 'Buscando cupos disponibles…'
    : seleccionada
      ? `Mostrando ${textoCupos(seleccionada.slots).toLowerCase()} de ${seleccionada.name}.`
      : `Mostrando ${textoCupos(totalSlots).toLowerCase()} de todas las especialidades.`;

  return (
    <section className="card specialty-filter" aria-labelledby="specialty-filter-heading">
      <div className="specialty-filter__head">
        <div>
          <h2 id="specialty-filter-heading" className="specialty-filter__title">
            Paso 1 · Elija una especialidad
          </h2>
          <p className="specialty-filter__meta">
            {options.length} especialidades · {conCupos} con cupos en los próximos 14 días
          </p>
        </div>

        <div className="specialty-filter__search">
          <label htmlFor={idBusqueda} className="sr-only">
            Buscar especialidad
          </label>
          <SearchIcon size={18} />
          <input
            id={idBusqueda}
            type="search"
            className="input"
            placeholder="Buscar especialidad…"
            autoComplete="off"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            aria-describedby={idResumen}
          />
        </div>
      </div>

      <div className="specialty-filter__chips" role="group" aria-label="Especialidades">
        {busqueda === '' ? (
          <button
            type="button"
            className="specialty-chip"
            aria-pressed={selectedId === ''}
            onClick={() => onSelect('')}
          >
            {selectedId === '' ? <CheckIcon size={16} /> : null}
            <span>Todas</span>
            <span className="specialty-chip__count" aria-hidden="true">
              {totalSlots}
            </span>
            <span className="sr-only">, {textoCupos(totalSlots)}</span>
          </button>
        ) : null}

        {chipsVisibles.map((o) => {
          const activa = o.id === selectedId;
          const vacia = o.slots === 0;
          return (
            <button
              key={o.id}
              type="button"
              className="specialty-chip"
              aria-pressed={activa}
              disabled={vacia && !activa}
              onClick={() => onSelect(o.id)}
            >
              {activa ? <CheckIcon size={16} /> : null}
              <span>{o.name}</span>
              <span className="specialty-chip__count" aria-hidden="true">
                {vacia ? 'Sin cupos' : o.slots}
              </span>
              <span className="sr-only">, {textoCupos(o.slots)}</span>
            </button>
          );
        })}

        {busqueda === '' && sinCupos > 0 ? (
          <button
            type="button"
            className="specialty-chip specialty-chip--toggle"
            aria-expanded={verSinCupos}
            onClick={() => setVerSinCupos((v) => !v)}
          >
            <span>{verSinCupos ? 'Ocultar sin cupos' : `Ver ${sinCupos} sin cupos`}</span>
            <ChevronDownIcon size={16} />
          </button>
        ) : null}

        {visibles.length === 0 ? (
          <p className="specialty-filter__empty">
            No hay especialidades que coincidan con «{busqueda}».{' '}
            <button type="button" className="link-button" onClick={() => setBusqueda('')}>
              Limpiar búsqueda
            </button>
          </p>
        ) : null}
      </div>

      <p id={idResumen} className="specialty-filter__summary" role="status" aria-live="polite">
        {resumen}
        {conCupos < options.length && !loading
          ? ' Las especialidades sin cupos se habilitan cuando el hospital publica nueva programación.'
          : ''}
      </p>
    </section>
  );
}
