import { REQUISITOS_CONTRASENA } from '@hhrh/contracts';
import { CheckIcon, CloseIcon } from './icons';

/**
 * Lista de requisitos de la contraseña nueva, que se marcan en verde a medida que se cumplen.
 * Las mismas reglas las valida el servidor (NewPasswordSchema en @hhrh/contracts).
 */
export function PasswordRequirements({ valor, id }: { valor: string; id: string }): React.JSX.Element {
  const cumplidos = REQUISITOS_CONTRASENA.filter((r) => r.cumple(valor)).length;
  return (
    <div className="pwd-reqs" id={id}>
      <p className="pwd-reqs__titulo">
        Su contraseña debe tener ({cumplidos} de {REQUISITOS_CONTRASENA.length}):
      </p>
      <ul className="pwd-reqs__lista">
        {REQUISITOS_CONTRASENA.map((r) => {
          const ok = r.cumple(valor);
          return (
            <li key={r.id} className={ok ? 'pwd-reqs__item pwd-reqs__item--ok' : 'pwd-reqs__item'}>
              <span className="pwd-reqs__icono" aria-hidden="true">
                {ok ? <CheckIcon size={14} /> : <CloseIcon size={14} />}
              </span>
              <span>
                {r.texto}
                <span className="sr-only">{ok ? ': cumplido' : ': pendiente'}</span>
              </span>
            </li>
          );
        })}
      </ul>
      <p className="pwd-reqs__consejo">
        Consejo: una frase fácil de recordar funciona bien, por ejemplo «MiCita#Huamanga2026».
      </p>
    </div>
  );
}
