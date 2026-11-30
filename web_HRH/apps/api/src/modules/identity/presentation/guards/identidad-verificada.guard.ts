import { Inject, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import type { RegistroRepository } from '../../application/ports/registro.repository';
import { REGISTRO_REPOSITORY } from '../../application/ports/tokens';
import type { RequestConUsuario } from '../types/authenticated-user';

const ROLES_DEL_TITULAR = new Set(['PACIENTE', 'REPRESENTANTE']);

/**
 * Spec 008: los resultados clínicos exigen identidad verificada (nivel N2).
 *
 * Solo aplica a pacientes y representantes; el personal del hospital no se ve afectado.
 * Las cuentas sin fila de registro (existentes o de personal) se consideran N2.
 */
@Injectable()
export class IdentidadVerificadaGuard implements CanActivate {
  constructor(@Inject(REGISTRO_REPOSITORY) private readonly registro: RegistroRepository) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestConUsuario>();
    const usuario = request.user;
    if (!usuario) return true; // El AuthGuard global ya decidió.

    const esSoloTitular = usuario.roles.every((rol) => ROLES_DEL_TITULAR.has(rol));
    if (!esSoloTitular) return true;

    const datos = await this.registro.findRegistro(usuario.id);
    if (datos?.nivel === 'N1') {
      throw new AppException(
        ERRORES.IDENTITY_NOT_VERIFIED,
        403,
        'Para ver resultados clínicos debe verificar su identidad. Envíe su solicitud desde «Verificar identidad» o acuda a ventanilla.',
      );
    }
    return true;
  }
}
