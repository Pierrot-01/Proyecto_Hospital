import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  CreateSpecialtySchema,
  UpdateSpecialtySchema,
  type SpecialtyResponse,
} from '@hhrh/contracts';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import { CurrentUser } from '../../../identity/presentation/decorators/current-user.decorator';
import { Roles } from '../../../identity/presentation/decorators/roles.decorator';
import type { UsuarioAutenticado } from '../../../identity/presentation/types/authenticated-user';
import { GestionarEspecialidadesUseCase } from '../../application/use-cases/gestionar-especialidades.usecase';

@Controller()
export class SpecialtiesController {
  constructor(
    @Inject(GestionarEspecialidadesUseCase)
    private readonly useCase: GestionarEspecialidadesUseCase,
  ) {}

  @Get('specialties')
  async listarPublicas(@Query('includeInactive') includeInactive?: string): Promise<SpecialtyResponse[]> {
    const onlyActive = includeInactive !== 'true';
    return await this.useCase.listar(onlyActive);
  }

  @Post('admin/specialties')
  @Roles('ADMINISTRADOR')
  @HttpCode(HttpStatus.CREATED)
  async crear(
    @Body() body: unknown,
    @CurrentUser() usuario: UsuarioAutenticado,
  ): Promise<SpecialtyResponse> {
    const parse = CreateSpecialtySchema.safeParse(body);
    if (!parse.success) {
      throw new AppException(
        ERRORES.VALIDATION_ERROR,
        422,
        parse.error.issues[0]?.message ?? 'Datos de especialidad inválidos.',
      );
    }
    return await this.useCase.crear(parse.data, usuario.id);
  }

  @Put('admin/specialties/:id')
  @Roles('ADMINISTRADOR')
  async actualizar(
    @Param('id') id: string,
    @Body() body: unknown,
    @CurrentUser() usuario: UsuarioAutenticado,
  ): Promise<SpecialtyResponse> {
    const parse = UpdateSpecialtySchema.safeParse(body);
    if (!parse.success) {
      throw new AppException(
        ERRORES.VALIDATION_ERROR,
        422,
        parse.error.issues[0]?.message ?? 'Datos de actualización inválidos.',
      );
    }
    return await this.useCase.actualizar(id, parse.data, usuario.id);
  }
}
