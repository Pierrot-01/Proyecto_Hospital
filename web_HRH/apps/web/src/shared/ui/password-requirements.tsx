import { REQUISITOS_CONTRASENA } from '@hhrh/contracts';
import { CheckIcon, CloseIcon } from './icons';

interface Requisito {
  id: string;
  texto: string;
  ok: boolean;
}

/**
 * Lista de requisitos de la contraseña nueva, que se marcan en verde a medida que se cumplen.
 * Las mismas reglas las valida el servidor (NewPasswordSchema en @hhrh/contracts).
 * Con `actual`, agrega la regla «distinta a su contraseña actual» (cambio de contraseña).
 */
export function PasswordRequirements({
  valor,
  id,
  actual,
}: {
  valor: string;
  id: string;
  actual?: string;
}): React.JSX.Element {
  const requisitos: Requisito[] = REQUISITOS_CONTRASENA.map((r) => ({
    id: r.id,
    texto: r.texto,
    ok: r.cumple(valor),
  }));
  if (actual !== undefined) {
    requisitos.push({
      id: 'distinta',
      texto: 'Distinta a su contraseña actual',
      ok: valor.length > 0 && valor !== actual,
    });
  }
  const cumplidos = requisitos.filter((r) => r.ok).length;

  return (
    <div className="pwd-reqs" id={id}>
      <p className="pwd-reqs__titulo" aria-live="polite">
        Su contraseña debe tener ({cumplidos} de {requisitos.length}):
      </p>
      <ul className="pwd-reqs__lista">
        {requisitos.map((r) => (
          <li key={r.id} className={r.ok ? 'pwd-reqs__item pwd-reqs__item--ok' : 'pwd-reqs__item'}>
            <span className="pwd-reqs__icono" aria-hidden="true">
              {r.ok ? <CheckIcon size={14} /> : <CloseIcon size={14} />}
            </span>
            <span>
              {r.texto}
              <span className="sr-only">{r.ok ? ': cumplido' : ': pendiente'}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="pwd-reqs__consejo">
        Consejo: una frase fácil de recordar funciona bien, por ejemplo «MiCita#Huamanga2026».
      </p>
    </div>
  );
}

/** Confirma en verde cuando las dos contraseñas coinciden (el error lo muestra el formulario). */
export function PasswordMatch({
  nueva,
  confirmacion,
}: {
  nueva: string;
  confirmacion: string;
}): React.JSX.Element | null {
  if (confirmacion.length === 0 || nueva !== confirmacion) return null;
  return (
    <p className="pwd-coincide" role="status">
      <CheckIcon size={14} />
      <span>Las contraseñas coinciden.</span>
    </p>
  );
}
