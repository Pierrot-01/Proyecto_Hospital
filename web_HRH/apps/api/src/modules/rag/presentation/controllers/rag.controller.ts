import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
} from '@nestjs/common';
import {
  RagQueryInputSchema,
  type RagQueryResponse,
} from '@hhrh/contracts';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import { OptionalAuth } from '../../../identity/presentation/decorators/optional-auth.decorator';
import { CurrentUser } from '../../../identity/presentation/decorators/current-user.decorator';
import type { UsuarioAutenticado } from '../../../identity/presentation/types/authenticated-user';
import { ConsultarAsistenteUseCase } from '../../application/use-cases/consultar-asistente.usecase';
import {
  ConsultarProximasCitasAsistenteUseCase,
  type ProximasCitasAsistenteResponse,
} from '../../application/use-cases/consultar-proximas-citas-asistente.usecase';

@Controller('rag')
export class RagController {
  constructor(
    @Inject(ConsultarAsistenteUseCase)
    private readonly useCase: ConsultarAsistenteUseCase,
    @Inject(ConsultarProximasCitasAsistenteUseCase)
    private readonly citasUseCase: ConsultarProximasCitasAsistenteUseCase,
  ) {}

  @OptionalAuth()
  @Post('query')
  @HttpCode(HttpStatus.OK)
  async consultar(
    @Body() body: unknown,
    @CurrentUser() usuario?: UsuarioAutenticado,
  ): Promise<RagQueryResponse> {
    const parse = RagQueryInputSchema.safeParse(body);
    if (!parse.success) {
      throw new AppException(
        ERRORES.VALIDATION_ERROR,
        422,
        parse.error.issues[0]?.message ?? 'Consulta RAG inválida.',
      );
    }

    return await this.useCase.ejecutar(parse.data, usuario?.id);
  }

  @OptionalAuth()
  @Get('citas')
  async consultarCitas(
    @CurrentUser() usuario?: UsuarioAutenticado,
  ): Promise<ProximasCitasAsistenteResponse> {
    return await this.citasUseCase.ejecutar(usuario?.id);
  }
}
