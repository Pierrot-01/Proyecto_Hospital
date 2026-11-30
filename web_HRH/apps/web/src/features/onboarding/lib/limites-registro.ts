import { CORREO_MAX, NOMBRE_MAX, REGLAS_DOCUMENTO, type DocumentType } from '@hhrh/contracts';
import type { FormEvent } from 'react';

/** Fecha de hoy (AAAA-MM-DD) en la hora de Perú, para el atributo `max` de los campos de fecha. */
export function hoyPeru(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date());
}

type Filtro = (valor: string) => string;

/** Corrige el texto mientras se escribe, antes de que lo lea el formulario. */
function filtrar(f: Filtro) {
  return (e: FormEvent<HTMLInputElement>): void => {
    const el = e.currentTarget;
    const limpio = f(el.value);
    if (limpio !== el.value) el.value = limpio;
  };
}

/** Atributos del campo "Número de documento" según el tipo elegido. */
export function propsDocumento(tipo: DocumentType | undefined) {
  const t = tipo ?? 'DNI';
  const regla = REGLAS_DOCUMENTO[t];
  return t === 'DNI'
    ? {
        maxLength: regla.max,
        inputMode: 'numeric' as const,
        onInput: filtrar((v) => v.replace(/\D/g, '').slice(0, regla.max)),
      }
    : {
        maxLength: regla.max,
        inputMode: 'text' as const,
        onInput: filtrar((v) => v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, regla.max)),
      };
}

/** Nombres y apellidos: letras, espacios simples, guion y apóstrofo. */
export const propsNombre = {
  maxLength: NOMBRE_MAX,
  onInput: filtrar((v) =>
    v
      .replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ '-]/g, '')
      .replace(/\s{2,}/g, ' ')
      .replace(/^\s+/, '')
      .slice(0, NOMBRE_MAX),
  ),
};

/** Celular peruano: solo dígitos, 9 como máximo. */
export const propsCelular = {
  maxLength: 9,
  inputMode: 'numeric' as const,
  onInput: filtrar((v) => v.replace(/\D/g, '').slice(0, 9)),
};

export const propsCorreo = {
  maxLength: CORREO_MAX,
  onInput: filtrar((v) => v.replace(/\s/g, '')),
};
