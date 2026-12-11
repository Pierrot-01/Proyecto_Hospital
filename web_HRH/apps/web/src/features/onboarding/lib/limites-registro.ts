import { CORREO_MAX, NOMBRE_MAX } from '@hhrh/contracts';
import { filtrar } from '../../../shared/lib/campos-formulario';

export { propsDocumento } from '../../../shared/lib/campos-formulario';

/** Fecha de hoy (AAAA-MM-DD) en la hora de Perú, para el atributo `max` de los campos de fecha. */
export function hoyPeru(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date());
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
  placeholder: 'Ej. 987654321',
  inputMode: 'numeric' as const,
  onInput: filtrar((v) => v.replace(/\D/g, '').slice(0, 9)),
};

export const propsCorreo = {
  maxLength: CORREO_MAX,
  onInput: filtrar((v) => v.replace(/\s/g, '')),
};
