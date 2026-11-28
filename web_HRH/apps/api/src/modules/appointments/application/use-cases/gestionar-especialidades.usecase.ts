import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import type { AuditoriaServicePort } from '../../../identity/application/ports/auditoria.service.port';
import type {
  CreateSpecialtyInput,
  SpecialtyResponse,
  UpdateSpecialtyInput,
} from '@hhrh/contracts';
import type { DisponibilidadRepository } from '../ports/disponibilidad.repository';
import { Especialidad } from '../../domain/entities/especialidad';

@Injectable()
export class GestionarEspecialidadesUseCase {
  constructor(
    @Inject('DisponibilidadRepository')
    private readonly repo: DisponibilidadRepository,
    @Inject('AuditoriaServicePort')
    private readonly auditService: AuditoriaServicePort,
  ) {}

  async crear(input: CreateSpecialtyInput, actorUserId: string): Promise<SpecialtyResponse> {
    const existente = await this.repo.findSpecialtyByCode(input.code);
    if (existente) {
      throw new AppException(
        ERRORES.CONFLICT,
        409,
        `Ya existe una especialidad registrada con el código "${input.code.toUpperCase()}".`,
      );
    }

    const id = randomUUID();
    const especialidad = new Especialidad({
      id,
      code: input.code,
      name: input.name,
      description: input.description,
      active: true,
    });

    await this.repo.createSpecialty({
      id: especialidad.id,
      code: especialidad.code,
      name: especialidad.name,
      description: especialidad.description,
      active: especialidad.active,
    });

    await this.auditService.append({
      tipoEvento: 'SPECIALTY_CREATED',
      actorUsuarioId: actorUserId,
      actorRoles: ['ADMINISTRADOR'],
      accion: 'CREATE_SPECIALTY',
      recursoTipo: 'APPOINTMENT',
      recursoId: especialidad.id,
      resultado: 'SUCCESS',
      ipOrigen: '127.0.0.1',
      userAgent: null,
      metadata: { code: especialidad.code, name: especialidad.name },
    });

    return {
      id: especialidad.id,
      code: especialidad.code,
      name: especialidad.name,
      description: especialidad.description,
      active: especialidad.active,
      createdAt: (especialidad.createdAt ?? new Date()).toISOString(),
      updatedAt: (especialidad.updatedAt ?? new Date()).toISOString(),
    };
  }

  async actualizar(
    id: string,
    input: UpdateSpecialtyInput,
    actorUserId: string,
  ): Promise<SpecialtyResponse> {
    const existente = await this.repo.findSpecialtyById(id);
    if (!existente) {
      throw new AppException(ERRORES.NOT_FOUND, 404, 'La especialidad solicitada no existe.');
    }

    await this.repo.updateSpecialty(id, {
      name: input.name,
      description: input.description,
      active: input.active,
    });

    await this.auditService.append({
      tipoEvento: 'SPECIALTY_UPDATED',
      actorUsuarioId: actorUserId,
      actorRoles: ['ADMINISTRADOR'],
      accion: 'UPDATE_SPECIALTY',
      recursoTipo: 'APPOINTMENT',
      recursoId: id,
      resultado: 'SUCCESS',
      ipOrigen: '127.0.0.1',
      userAgent: null,
      metadata: { changes: input },
    });

    const actualizado = await this.repo.findSpecialtyById(id);
    return {
      id: actualizado?.id ?? id,
      code: actualizado?.code ?? existente.code,
      name: actualizado?.name ?? existente.name,
      description: actualizado?.description ?? existente.description,
      active: actualizado?.active ?? true,
      createdAt: (actualizado?.createdAt ?? new Date()).toISOString(),
      updatedAt: (actualizado?.updatedAt ?? new Date()).toISOString(),
    };
  }

  async listar(onlyActive = true): Promise<SpecialtyResponse[]> {
    const items = await this.repo.listSpecialties(onlyActive);
    return items.map((esp) => ({
      id: esp.id,
      code: esp.code,
      name: esp.name,
      description: esp.description,
      active: esp.active ?? true,
      createdAt: (esp.createdAt ?? new Date()).toISOString(),
      updatedAt: (esp.updatedAt ?? new Date()).toISOString(),
    }));
  }
}
