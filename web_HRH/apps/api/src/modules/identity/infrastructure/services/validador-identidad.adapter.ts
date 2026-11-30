import { Injectable } from '@nestjs/common';
import type {
  DatosDocumentoAValidar,
  ValidadorIdentidadPort,
} from '../../application/ports/validador-identidad.port';

/**
 * Validador de identidad SIMULADO (proyecto académico, spec 001 y 008).
 *
 * En un despliegue real consultaría RENIEC. Aquí aplica reglas verificables sin datos
 * externos: la fecha de emisión no puede ser futura ni anterior al nacimiento. Además,
 * por convención de pruebas, los DNI que terminan en `000` se consideran no válidos,
 * para poder demostrar el rechazo.
 */
@Injectable()
export class ValidadorIdentidadSimuladoAdapter implements ValidadorIdentidadPort {
  verificar(datos: DatosDocumentoAValidar): Promise<boolean> {
    const hoy = new Date().toISOString().slice(0, 10);
    const valido =
      datos.fechaEmision <= hoy &&
      datos.fechaEmision >= datos.fechaNacimiento &&
      !datos.numeroDocumento.endsWith('000');
    return Promise.resolve(valido);
  }
}
