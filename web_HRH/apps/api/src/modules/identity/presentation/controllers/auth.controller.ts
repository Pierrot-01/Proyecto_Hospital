import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import {
  ChangePasswordRequestSchema,
  ForgotPasswordRequestSchema,
  LoginRequestSchema,
  ResetPasswordRequestSchema,
  SelfRegisterRequestSchema,
  type SelfRegisterRequest,
} from '@hhrh/contracts';
import { RouteConfig } from '@nestjs/platform-fastify';
import { ZodValidationPipe } from '../../../../shared/http/zod-validation.pipe';
import { CsrfService } from '../../../../shared/http/csrf.service';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import { AutenticarUsuarioUseCase } from '../../application/use-cases/autenticar-usuario.usecase';
import { CerrarSesionUseCase } from '../../application/use-cases/cerrar-sesion.usecase';
import { RenovarSesionUseCase } from '../../application/use-cases/renovar-sesion.usecase';
import { RecuperarPasswordUseCase } from '../../application/use-cases/recuperar-password.usecase';
import { RestablecerPasswordUseCase } from '../../application/use-cases/restablecer-password.usecase';
import { CambiarPasswordUseCase } from '../../application/use-cases/cambiar-password.usecase';
import { ObtenerPerfilUseCase } from '../../application/use-cases/obtener-perfil.usecase';
import { AutorregistrarPacienteUseCase } from '../../application/use-cases/autorregistrar-paciente.usecase';
import type { RegistroRepository } from '../../application/ports/registro.repository';
import { REGISTRO_REPOSITORY } from '../../application/ports/tokens';
import { LoginRateLimiter } from '../../infrastructure/security/login-rate-limiter';
import { CurrentUser } from '../decorators/current-user.decorator';
import { OptionalAuth } from '../decorators/optional-auth.decorator';
import { Public } from '../decorators/public.decorator';
import { RequirePermission } from '../decorators/require-permission.decorator';
import {
  establecerCookiesSesion,
  leerRefreshToken,
  limpiarCookiesSesion,
  opcionesCookiesDesdeConfig,
} from '../cookies/session-cookies';
import { presentarMe } from '../presenters/me.presenter';
import type { RequestConUsuario, UsuarioAutenticado } from '../types/authenticated-user';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../../../shared/config/env.schema';

type RequestConContexto = FastifyRequest & RequestConUsuario;

function userAgentDe(request: FastifyRequest): string | null {
  const valor = request.headers['user-agent'];
  return typeof valor === 'string' ? valor.slice(0, 400) : null;
}

@Controller('auth')
export class AuthController {
  constructor(
    @Inject(AutenticarUsuarioUseCase) private readonly autenticar: AutenticarUsuarioUseCase,
    @Inject(CerrarSesionUseCase) private readonly cerrar: CerrarSesionUseCase,
    @Inject(RenovarSesionUseCase) private readonly renovar: RenovarSesionUseCase,
    @Inject(RecuperarPasswordUseCase) private readonly recuperar: RecuperarPasswordUseCase,
    @Inject(RestablecerPasswordUseCase) private readonly restablecer: RestablecerPasswordUseCase,
    @Inject(CambiarPasswordUseCase) private readonly cambiar: CambiarPasswordUseCase,
    @Inject(ObtenerPerfilUseCase) private readonly perfil: ObtenerPerfilUseCase,
    @Inject(CsrfService) private readonly csrf: CsrfService,
    @Inject(LoginRateLimiter) private readonly rateLimiter: LoginRateLimiter,
    @Inject(ConfigService) private readonly config: ConfigService<Env, true>,
    @Inject(AutorregistrarPacienteUseCase) private readonly autorregistrar: AutorregistrarPacienteUseCase,
    @Inject(REGISTRO_REPOSITORY) private readonly registro: RegistroRepository,
  ) {}

  private get opcionesCookies() {
    return opcionesCookiesDesdeConfig(this.config);
  }

  @Get('csrf')
  @OptionalAuth()
  obtenerCsrf(@Req() request: RequestConContexto): { csrfToken: string; expiresAt: string } {
    const emitido = this.csrf.emitir(request.user?.sessionId);
    return { csrfToken: emitido.csrfToken, expiresAt: emitido.expiresAt.toISOString() };
  }

  @Post('login')
  @Public()
  @HttpCode(200)
  async login(
    @Body(new ZodValidationPipe(LoginRequestSchema))
    body: { documentType: 'DNI' | 'CE' | 'PASAPORTE'; documentNumber: string; password: string },
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<unknown> {
    await this.rateLimiter.asegurarPermitido(body.documentType, body.documentNumber);
    try {
      const resultado = await this.autenticar.execute({
        tipoDocumento: body.documentType,
        numeroDocumento: body.documentNumber,
        password: body.password,
        ip: request.ip,
        userAgent: userAgentDe(request),
      });
      await this.rateLimiter.limpiar(body.documentType, body.documentNumber);
      establecerCookiesSesion(
        reply,
        { accessToken: resultado.accessToken, refreshToken: resultado.refreshToken },
        this.opcionesCookies,
      );
      return {
        user: presentarMe(resultado.usuario, resultado.roles),
        sessionId: resultado.sessionId,
        expiresAt: resultado.expiraEn.toISOString(),
      };
    } catch (error) {
      if (
        error instanceof AppException &&
        (error.code === ERRORES.INVALID_CREDENTIALS || error.code === ERRORES.ACCOUNT_LOCKED)
      ) {
        await this.rateLimiter.registrarFallo(body.documentType, body.documentNumber);
      }
      throw error;
    }
  }

  @Post('logout')
  @HttpCode(204)
  @RequirePermission('session:revoke:self')
  async logout(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<void> {
    await this.cerrar.execute({
      sessionId: usuario.sessionId,
      usuarioId: usuario.id,
      roles: usuario.roles,
      ip: request.ip,
      userAgent: userAgentDe(request),
    });
    limpiarCookiesSesion(reply, this.opcionesCookies);
  }

  @Post('refresh')
  @Public()
  @HttpCode(200)
  async refresh(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<unknown> {
    const refreshToken = leerRefreshToken(request);
    if (!refreshToken) {
      throw new UnauthorizedException('Sesión inválida o expirada.');
    }
    const resultado = await this.renovar.execute({
      refreshToken,
      ip: request.ip,
      userAgent: userAgentDe(request),
    });
    establecerCookiesSesion(
      reply,
      { accessToken: resultado.accessToken, refreshToken: resultado.refreshToken },
      this.opcionesCookies,
    );
    return {
      user: presentarMe(resultado.usuario, resultado.roles),
      sessionId: resultado.sessionId,
      expiresAt: resultado.expiraEn.toISOString(),
    };
  }

  @Get('me')
  async me(@CurrentUser() usuario: UsuarioAutenticado): Promise<unknown> {
    const [{ usuario: entidad, roles }, datosRegistro] = await Promise.all([
      this.perfil.execute(usuario.id),
      this.registro.findRegistro(usuario.id),
    ]);
    return {
      ...presentarMe(entidad, roles),
      // Spec 008: sin fila de registro, la cuenta se considera verificada (N2).
      accessLevel: datosRegistro?.nivel ?? 'N2',
      mustChangePassword: datosRegistro?.debeCambiarPassword ?? false,
    };
  }

  /**
   * Spec 008 · autorregistro web (nivel N1: solo citas). Responde siempre 202 con el mismo
   * mensaje para no revelar si el documento ya tiene cuenta.
   */
  @Post('register')
  @Public()
  @HttpCode(202)
  @RouteConfig({ rateLimit: { max: 5, timeWindow: '15 minutes' } })
  async register(
    @Body(new ZodValidationPipe(SelfRegisterRequestSchema)) body: SelfRegisterRequest,
    @Req() request: FastifyRequest,
  ): Promise<{ message: string }> {
    await this.autorregistrar.execute({
      request: body,
      ipOrigin: request.ip,
      userAgent: userAgentDe(request),
    });
    return {
      message:
        'Si los datos son correctos, le enviamos un correo para crear su contraseña. Revise también la carpeta de spam.',
    };
  }

  @Post('password/forgot')
  @Public()
  @HttpCode(202)
  async forgot(
    @Body(new ZodValidationPipe(ForgotPasswordRequestSchema))
    body: { documentType: 'DNI' | 'CE' | 'PASAPORTE'; documentNumber: string },
    @Req() request: FastifyRequest,
  ): Promise<void> {
    await this.recuperar.execute({
      tipoDocumento: body.documentType,
      numeroDocumento: body.documentNumber,
      ip: request.ip,
      userAgent: userAgentDe(request),
    });
  }

  @Post('password/reset')
  @Public()
  @HttpCode(204)
  async reset(
    @Body(new ZodValidationPipe(ResetPasswordRequestSchema))
    body: { token: string; newPassword: string },
    @Req() request: FastifyRequest,
  ): Promise<void> {
    await this.restablecer.execute({
      token: body.token,
      newPassword: body.newPassword,
      ip: request.ip,
      userAgent: userAgentDe(request),
    });
  }

  @Post('password/change')
  @HttpCode(204)
  @RequirePermission('password:change:self')
  async changePassword(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Body(new ZodValidationPipe(ChangePasswordRequestSchema))
    body: { currentPassword: string; newPassword: string },
    @Req() request: FastifyRequest,
  ): Promise<void> {
    await this.cambiar.execute({
      usuarioId: usuario.id,
      sessionId: usuario.sessionId,
      roles: usuario.roles,
      currentPassword: body.currentPassword,
      newPassword: body.newPassword,
      ip: request.ip,
      userAgent: userAgentDe(request),
    });
    // Spec 008: al cambiar la contraseña deja de ser temporal.
    await this.registro.marcarPasswordCambiada(usuario.id, new Date());
  }
}
