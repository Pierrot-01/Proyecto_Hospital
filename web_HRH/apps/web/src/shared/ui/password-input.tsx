import { useState, type InputHTMLAttributes, type KeyboardEvent } from 'react';
import { AlertTriangleIcon, EyeIcon, EyeOffIcon } from './icons';

type PasswordInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>;

/**
 * Campo de contraseña con botón para mostrar u ocultar el texto.
 *
 * Acepta las mismas props que `Input` (incluido el `ref` de react-hook-form, que en
 * React 19 llega como prop). El botón es `type="button"` para no enviar el formulario
 * y anuncia su estado con `aria-pressed`. Avisa cuando Bloq Mayús está activado,
 * la causa más común de una contraseña "incorrecta".
 */
export function PasswordInput({
  className,
  id,
  onKeyDown,
  onKeyUp,
  onBlur,
  ...rest
}: PasswordInputProps): React.JSX.Element {
  const [visible, setVisible] = useState(false);
  const [mayusculas, setMayusculas] = useState(false);
  const clases = ['input', 'password-input__field', className ?? '']
    .filter((valor) => valor.length > 0)
    .join(' ');

  const revisarMayusculas = (e: KeyboardEvent<HTMLInputElement>): void => {
    setMayusculas(e.getModifierState('CapsLock'));
  };

  return (
    <>
      <div className="password-input">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          className={clases}
          {...rest}
          onKeyDown={(e) => {
            revisarMayusculas(e);
            onKeyDown?.(e);
          }}
          onKeyUp={(e) => {
            revisarMayusculas(e);
            onKeyUp?.(e);
          }}
          onBlur={(e) => {
            setMayusculas(false);
            onBlur?.(e);
          }}
        />
        <button
          type="button"
          className="password-input__toggle"
          aria-pressed={visible}
          aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          {...(id !== undefined ? { 'aria-controls': id } : {})}
          title={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          onClick={() => setVisible((v) => !v)}
        >
          {visible ? <EyeOffIcon size={18} /> : <EyeIcon size={18} />}
        </button>
      </div>
      <p className="password-input__aviso" role="status" aria-live="polite">
        {mayusculas ? (
          <>
            <AlertTriangleIcon size={14} />
            <span>Bloq Mayús está activado.</span>
          </>
        ) : null}
      </p>
    </>
  );
}
