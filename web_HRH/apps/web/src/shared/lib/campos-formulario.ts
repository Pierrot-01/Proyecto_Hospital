import { REGLAS_DOCUMENTO, type DocumentType } from '@hhrh/contracts';
import type { FormEvent } from 'react';

type Filtro = (valor: string) => string;

/** Corrige el texto mientras se escribe, antes de que lo lea el formulario. */
export function filtrar(f: Filtro) {
  return (e: FormEvent<HTMLInputElement>): void => {
    const el = e.currentTarget;
    const limpio = f(el.value);
    if (limpio !== el.value) el.value = limpio;
  };
}

const EJEMPLO_DOCUMENTO: Record<DocumentType, string> = {
  DNI: 'Ej. 45678912',
  CE: 'Ej. 001234567',
  PASAPORTE: 'Ej. 116789012',
};

/**
 * Atributos del campo "Número de documento" según el tipo elegido: teclado numérico para
 * el DNI, ejemplo y filtro que quita lo no válido y recorta al largo máximo. No usa
 * `maxLength` para que un texto pegado como «4567-8912» se limpie antes de recortarse.
 */
export function propsDocumento(tipo: DocumentType | undefined) {
  const t = tipo ?? 'DNI';
  const regla = REGLAS_DOCUMENTO[t];
  return t === 'DNI'
    ? {
        inputMode: 'numeric' as const,
        placeholder: EJEMPLO_DOCUMENTO[t],
        onInput: filtrar((v) => v.replace(/\D/g, '').slice(0, regla.max)),
      }
    : {
        inputMode: 'text' as const,
        placeholder: EJEMPLO_DOCUMENTO[t],
        onInput: filtrar((v) => v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, regla.max)),
      };
}
