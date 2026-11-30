import { useState, type InputHTMLAttributes } from 'react';
import { EyeIcon, EyeOffIcon } from './icons';

type PasswordInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>;

/**
 * Campo de contraseña con botón para mostrar u ocultar el texto.
 *
 * Acepta las mismas props que `Input` (incluido el `ref` de react-hook-form, que en
 * React 19 llega como prop). El botón es `type="button"` para no enviar el formulario
 * y anuncia su estado con `aria-pressed`.
 */
export function PasswordInput({ className, id, ...rest }: PasswordInputProps): React.JSX.Element {
  const [visible, setVisible] = useState(false);
  const clases = ['input', 'password-input__field', className ?? '']
    .filter((valor) => valor.length > 0)
    .join(' ');

  return (
    <div className="password-input">
      <input id={id} type={visible ? 'text' : 'password'} className={clases} {...rest} />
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
  );
}
