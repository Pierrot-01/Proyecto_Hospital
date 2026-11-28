import { Inject, Injectable } from '@nestjs/common';
import type { SesionRepository } from '../../application/ports/sesion.repository';
import { SESION_REPOSITORY } from '../../application/ports/tokens';
import type { Sesion } from '../../domain/entities/sesion';

@Injectable()
export class ListarSesionesUseCase {
  constructor(@Inject(SESION_REPOSITORY) private readonly sesiones: SesionRepository) {}

  async execute(input: { usuarioId: string; sessionIdActual: string }): Promise<
    Array<{ sesion: Sesion; actual: boolean }>
  > {
    const activas = await this.sesiones.listActiveByUser(input.usuarioId);
    return activas.map((sesion) => ({
      sesion,
      actual: sesion.id === input.sessionIdActual,
    }));
  }
}
