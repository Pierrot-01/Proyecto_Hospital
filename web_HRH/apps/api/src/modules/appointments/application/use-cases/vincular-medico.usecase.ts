import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import type { AuditoriaServicePort } from '../../../identity/application/ports/auditoria.service.port';
import type { DoctorResponse, RegisterDoctorInput } from '@hhrh/contracts';
import type { DisponibilidadRepository } from '../ports/disponibilidad.repository';
import { USUARIO_REPOSITORY } from '../../../identity/application/ports/tokens';
import type { UsuarioRepository } from '../../../identity/application/ports/usuario.repository';
import { Medico } from '../../domain/entities/medico';
import { nombreVisibleMedico } from '../../domain/services/nombre-medico';

@Injectable()
export class VincularMedicoUseCase {
  constructor(
    @Inject('DisponibilidadRepository')
    private readonly repo: DisponibilidadRepository,
    @Inject(USUARIO_REPOSITORY)
    private readonly usuarioRepo: UsuarioRepository,
    @Inject('AuditoriaServicePort')
    private readonly auditService: AuditoriaServicePort,
  ) {}

  async ejecutar(input: RegisterDoctorInput, actorUserId: string): Promise<DoctorResponse> {
    const usuario = await this.usuarioRepo.findById(input.userId);
    if (!usuario) {
      throw new AppException(ERRORES.NOT_FOUND, 404, 'La cuenta de usuario indicada no existe.');
    }

    const roles = await this.usuarioRepo.findRoles(input.userId);
    if (!roles.includes('MEDICO')) {
      throw new AppException(
        ERRORES.VALIDATION_ERROR,
        422,
        'La cuenta de usuario no posee el rol facultativo MEDICO requerido para ejercer asistencialmente.',
      );
    }

    const especialidad = await this.repo.findSpecialtyById(input.specialtyId);
    if (!especialidad) {
      throw new AppException(
        ERRORES.NOT_FOUND,
        404,
        'La especialidad asistencial indicada no existe o se encuentra inactiva.',
      );
    }

    const cmpExistente = await this.repo.findDoctorByCmp(input.cmpNumber);
    if (cmpExistente) {
      throw new AppException(
        ERRORES.CONFLICT,
        409,
        `Ya existe un médico registrado con el número de colegiatura "${input.cmpNumber.toUpperCase()}".`,
      );
    }

    const doctorExistente = await this.repo.findDoctorByUserId(input.userId);
    if (doctorExistente) {
      throw new AppException(
        ERRORES.CONFLICT,
        409,
        'El usuario institucional ya cuenta con un perfil médico vinculado en el hospital.',
      );
    }

    const id = randomUUID();
    const medico = new Medico({
      id,
      userId: input.userId,
      specialtyId: input.specialtyId,
      cmpNumber: input.cmpNumber,
      rneNumber: input.rneNumber ?? null,
      active: true,
    });

    await this.repo.createDoctor({
      id: medico.id,
      userId: medico.userId,
      specialtyId: medico.specialtyId,
      cmpNumber: medico.cmpNumber,
      rneNumber: medico.rneNumber,
      active: medico.active,
    });

    await this.auditService.append({
      tipoEvento: 'DOCTOR_LINKED',
      actorUsuarioId: actorUserId,
      actorRoles: ['ADMINISTRADOR'],
      accion: 'LINK_DOCTOR',
      recursoTipo: 'USER',
      recursoId: medico.id,
      resultado: 'SUCCESS',
      ipOrigen: '127.0.0.1',
      userAgent: null,
      metadata: {
        userId: medico.userId,
        specialtyId: medico.specialtyId,
        cmpNumber: medico.cmpNumber,
        rneNumber: medico.rneNumber,
      },
    });

    return {
      id: medico.id,
      userId: medico.userId,
      fullName: nombreVisibleMedico(usuario.nombres, usuario.apellidos),
      cmpNumber: medico.cmpNumber,
      rneNumber: medico.rneNumber,
      specialtyId: especialidad.id,
      specialtyName: especialidad.name,
      active: medico.active,
      createdAt: new Date().toISOString(),
    };
  }

  async listar(filter?: { specialtyId?: string | undefined; onlyActive?: boolean | undefined }): Promise<DoctorResponse[]> {
    const medicos = await this.repo.listDoctors(filter);
    return medicos.map((m) => ({
      id: m.id,
      userId: m.userId,
      fullName: m.fullName,
      cmpNumber: m.cmpNumber,
      rneNumber: m.rneNumber,
      specialtyId: m.specialtyId,
      specialtyName: m.specialtyName,
      active: m.active ?? true,
      createdAt: new Date().toISOString(),
    }));
  }
}
