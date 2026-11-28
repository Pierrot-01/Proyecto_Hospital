import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import type { UsuarioRepository } from '../../application/ports/usuario.repository';
import { USUARIO_REPOSITORY } from '../../application/ports/tokens';
import type { RolCode } from '../../domain/entities/rol';
import type { Usuario } from '../../domain/entities/usuario';

@Injectable()
export class ObtenerPerfilUseCase {
  constructor(@Inject(USUARIO_REPOSITORY) private readonly usuarios: UsuarioRepository) {}

  async execute(usuarioId: string): Promise<{ usuario: Usuario; roles: RolCode[] }> {
    const usuario = await this.usuarios.findById(usuarioId);
    if (!usuario) {
      throw new AppException(
        ERRORES.UNAUTHENTICATED,
        HttpStatus.UNAUTHORIZED,
        'Sesión inválida o expirada.',
      );
    }
    const roles = await this.usuarios.findRoles(usuario.id);
    return { usuario, roles };
  }
}
