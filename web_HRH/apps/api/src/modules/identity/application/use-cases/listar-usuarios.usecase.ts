import { Inject, Injectable } from '@nestjs/common';
import type { UserListQuery, UserListResponse } from '@hhrh/contracts';
import type { UsuarioRepository } from '../ports/usuario.repository';
import { USUARIO_REPOSITORY } from '../ports/tokens';
import { usuarioAUserSummary } from './crear-usuario.usecase';

@Injectable()
export class ListarUsuariosUseCase {
  constructor(
    @Inject(USUARIO_REPOSITORY)
    private readonly usuarios: UsuarioRepository,
  ) {}

  async execute(query: UserListQuery): Promise<UserListResponse> {
    const page = Math.max(1, query.page || 1);
    const pageSize = Math.min(50, Math.max(1, query.pageSize || 10));

    const resultado = await this.usuarios.list({
      status: query.status,
      role: query.role,
      q: query.q,
      page,
      pageSize,
    });

    return {
      items: resultado.items.map(({ usuario, roles }) => usuarioAUserSummary(usuario, roles)),
      page,
      pageSize,
      total: resultado.total,
    };
  }
}
