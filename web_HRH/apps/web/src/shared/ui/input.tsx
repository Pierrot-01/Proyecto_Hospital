import type { InputHTMLAttributes } from 'react';

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>): React.JSX.Element {
  const clases = ['input', className ?? ''].filter((valor) => valor.length > 0).join(' ');
  return <input className={clases} {...rest} />;
}
