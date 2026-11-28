import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Query,
} from '@nestjs/common';
import {
  RegisterDoctorSchema,
  type DoctorResponse,
} from '@hhrh/contracts';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import { CurrentUser } from '../../../identity/presentation/decorators/current-user.decorator';
import { Roles } from '../../../identity/presentation/decorators/roles.decorator';
import type { UsuarioAutenticado } from '../../../identity/presentation/types/authenticated-user';
import { VincularMedicoUseCase } from '../../application/use-cases/vincular-medico.usecase';

@Controller()
export class DoctorsController {
  constructor(
    @Inject(VincularMedicoUseCase)
    private readonly useCase: VincularMedicoUseCase,
  ) {}

  @Get('doctors')
  async listar(
    @Query('specialtyId') specialtyId?: string,
    @Query('includeInactive') includeInactive?: string,
  ): Promise<DoctorResponse[]> {
    const onlyActive = includeInactive !== 'true';
    return await this.useCase.listar({ specialtyId: specialtyId ?? undefined, onlyActive });
  }

  @Post('admin/doctors')
  @Roles('ADMINISTRADOR')
  @HttpCode(HttpStatus.CREATED)
  async vincular(
    @Body() body: unknown,
    @CurrentUser() usuario: UsuarioAutenticado,
  ): Promise<DoctorResponse> {
    const parse = RegisterDoctorSchema.safeParse(body);
    if (!parse.success) {
      throw new AppException(
        ERRORES.VALIDATION_ERROR,
        422,
        parse.error.issues[0]?.message ?? 'Datos de registro de médico inválidos.',
      );
    }
    return await this.useCase.ejecutar(parse.data, usuario.id);
  }
}
