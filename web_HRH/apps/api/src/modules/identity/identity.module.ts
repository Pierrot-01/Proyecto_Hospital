import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '../../shared/config/config.module';
import { DatabaseModule } from '../../shared/database/database.module';
import { RedisModule } from '../../shared/redis/redis.module';
import { MinioModule } from '../../shared/storage/minio.module';
import { CsrfService } from '../../shared/http/csrf.service';
import { RelojSistema } from '../../shared/time/system-clock';
import { AutenticarUsuarioUseCase } from './application/use-cases/autenticar-usuario.usecase';
import { CambiarPasswordUseCase } from './application/use-cases/cambiar-password.usecase';
import { CerrarSesionUseCase } from './application/use-cases/cerrar-sesion.usecase';
import { ListarSesionesUseCase } from './application/use-cases/listar-sesiones.usecase';
import { ObtenerPerfilUseCase } from './application/use-cases/obtener-perfil.usecase';
import { AutorizarAccesoUseCase } from './application/use-cases/autorizar-acceso.usecase';
import { GestionarRepresentacionUseCase } from './application/use-cases/gestionar-representacion.usecase';
import { ConsultarAuditoriaUseCase } from './application/use-cases/consultar-auditoria.usecase';
import { RecuperarPasswordUseCase } from './application/use-cases/recuperar-password.usecase';
import { RenovarSesionUseCase } from './application/use-cases/renovar-sesion.usecase';
import { RestablecerPasswordUseCase } from './application/use-cases/restablecer-password.usecase';
import { RevocarSesionUseCase } from './application/use-cases/revocar-sesion.usecase';
import { CrearUsuarioUseCase } from './application/use-cases/crear-usuario.usecase';
import { AsignarRolesUseCase } from './application/use-cases/asignar-roles.usecase';
import { ActualizarUsuarioUseCase } from './application/use-cases/actualizar-usuario.usecase';
import { ListarUsuariosUseCase } from './application/use-cases/listar-usuarios.usecase';
import { RegistrarPacienteVentanillaUseCase } from './application/use-cases/registrar-paciente-ventanilla.usecase';
import { AutorregistrarPacienteUseCase } from './application/use-cases/autorregistrar-paciente.usecase';
import { VerificacionIdentidadUseCase } from './application/use-cases/verificacion-identidad.usecase';
import { RegistroDrizzleRepository } from './infrastructure/persistence/registro.drizzle-repository';
import { ValidadorIdentidadSimuladoAdapter } from './infrastructure/services/validador-identidad.adapter';
import { AdmissionPatientsController } from './presentation/controllers/admission-patients.controller';
import { IdentityVerificationController } from './presentation/controllers/identity-verification.controller';
import { IdentidadVerificadaGuard } from './presentation/guards/identidad-verificada.guard';
import {
  AUDITORIA_REPOSITORY,
  AUDITORIA_SERVICE,
  AUDITOR_SCOPE_REPOSITORY,
  EVIDENCE_STORAGE,
  IDENTITY_UNIT_OF_WORK,
  NOTIFICADOR,
  OUTBOX_REPOSITORY,
  PACIENTE_PORT,
  PASSWORD_HASHER,
  PASSWORD_RESET_REPOSITORY,
  REGISTRO_REPOSITORY,
  RELOJ,
  REPRESENTACION_REPOSITORY,
  REVOCATION_LIST,
  ROL_REPOSITORY,
  SESION_REPOSITORY,
  TOKEN_SERVICE,
  USUARIO_REPOSITORY,
  VALIDADOR_FILIACION,
  VALIDADOR_IDENTIDAD,
} from './application/ports/tokens';
import { AuditService } from './infrastructure/audit/audit.service';
import { OutboxNotificador } from './infrastructure/messaging/outbox.notificador';
import { OutboxDrizzleRepository } from './infrastructure/messaging/outbox.repository';
import { OutboxWorker } from './infrastructure/messaging/outbox.worker';
import { AuditorScopeDrizzleRepository } from './infrastructure/persistence/auditor-scope.drizzle-repository';
import { AuditoriaDrizzleRepository } from './infrastructure/persistence/auditoria.drizzle-repository';
import { PasswordResetDrizzleRepository } from './infrastructure/persistence/password-reset.drizzle-repository';
import { IdentityDrizzleUnitOfWork } from './infrastructure/persistence/identity-unit-of-work';
import { RepresentacionDrizzleRepository } from './infrastructure/persistence/representacion.drizzle-repository';
import { PacienteDrizzleAdapter } from './infrastructure/persistence/paciente.drizzle-adapter';
import { ValidadorFiliacionAdapter } from './infrastructure/services/validador-filiacion.adapter';
import { RolDrizzleRepository } from './infrastructure/persistence/rol.drizzle-repository';
import { SesionDrizzleRepository } from './infrastructure/persistence/sesion.drizzle-repository';
import { UsuarioDrizzleRepository } from './infrastructure/persistence/usuario.drizzle-repository';
import { Argon2PasswordHasher } from './infrastructure/security/argon2-password-hasher';
import { JoseTokenService } from './infrastructure/security/jose-token-service';
import { LoginRateLimiter } from './infrastructure/security/login-rate-limiter';
import { RedisRevocationList } from './infrastructure/security/revocation-list.redis';
import { MinioEvidenceAdapter } from './infrastructure/storage/minio-evidence.adapter';
import { AuthController } from './presentation/controllers/auth.controller';
import { HealthController } from './presentation/controllers/health.controller';
import { SessionsController } from './presentation/controllers/sessions.controller';
import { RepresentationsController } from './presentation/controllers/representations.controller';
import { AuditController } from './presentation/controllers/audit.controller';
import { UsersController } from './presentation/controllers/users.controller';
import { AuthGuard } from './presentation/guards/auth.guard';
import { CsrfGuard } from './presentation/guards/csrf.guard';
import { ObjectOwnerGuard } from './presentation/guards/object-owner.guard';
import { RolesGuard } from './presentation/guards/roles.guard';

@Module({
  imports: [ConfigModule, DatabaseModule, RedisModule, MinioModule],
  controllers: [
    AuthController,
    SessionsController,
    HealthController,
    RepresentationsController,
    AuditController,
    UsersController,
    AdmissionPatientsController,
    IdentityVerificationController,
  ],
  providers: [
    // Puertos -> adaptadores
    { provide: USUARIO_REPOSITORY, useClass: UsuarioDrizzleRepository },
    { provide: SESION_REPOSITORY, useClass: SesionDrizzleRepository },
    { provide: REPRESENTACION_REPOSITORY, useClass: RepresentacionDrizzleRepository },
    { provide: PACIENTE_PORT, useClass: PacienteDrizzleAdapter },
    { provide: VALIDADOR_FILIACION, useClass: ValidadorFiliacionAdapter },
    { provide: AUDITORIA_REPOSITORY, useClass: AuditoriaDrizzleRepository },
    { provide: ROL_REPOSITORY, useClass: RolDrizzleRepository },
    { provide: AUDITOR_SCOPE_REPOSITORY, useClass: AuditorScopeDrizzleRepository },
    { provide: PASSWORD_RESET_REPOSITORY, useClass: PasswordResetDrizzleRepository },
    { provide: OUTBOX_REPOSITORY, useClass: OutboxDrizzleRepository },
    { provide: PASSWORD_HASHER, useClass: Argon2PasswordHasher },
    { provide: TOKEN_SERVICE, useClass: JoseTokenService },
    { provide: NOTIFICADOR, useClass: OutboxNotificador },
    { provide: RELOJ, useClass: RelojSistema },
    { provide: EVIDENCE_STORAGE, useClass: MinioEvidenceAdapter },
    { provide: REVOCATION_LIST, useClass: RedisRevocationList },
    { provide: AUDITORIA_SERVICE, useClass: AuditService },
    { provide: AuditService, useExisting: AUDITORIA_SERVICE },
    { provide: IDENTITY_UNIT_OF_WORK, useClass: IdentityDrizzleUnitOfWork },
    { provide: REGISTRO_REPOSITORY, useClass: RegistroDrizzleRepository },
    { provide: VALIDADOR_IDENTIDAD, useClass: ValidadorIdentidadSimuladoAdapter },

    // Casos de uso
    AutenticarUsuarioUseCase,
    CerrarSesionUseCase,
    RenovarSesionUseCase,
    RecuperarPasswordUseCase,
    RestablecerPasswordUseCase,
    CambiarPasswordUseCase,
    ListarSesionesUseCase,
    RevocarSesionUseCase,
    ObtenerPerfilUseCase,
    AutorizarAccesoUseCase,
    GestionarRepresentacionUseCase,
    ConsultarAuditoriaUseCase,
    CrearUsuarioUseCase,
    AsignarRolesUseCase,
    ActualizarUsuarioUseCase,
    ListarUsuariosUseCase,
    RegistrarPacienteVentanillaUseCase,
    AutorregistrarPacienteUseCase,
    VerificacionIdentidadUseCase,
    IdentidadVerificadaGuard,

    // Infraestructura transversal
    CsrfService,
    LoginRateLimiter,
    OutboxWorker,

    // Guardas globales
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: CsrfGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: ObjectOwnerGuard },
  ],
  exports: [
    AUDITORIA_SERVICE,
    AuditService,
    USUARIO_REPOSITORY,
    OUTBOX_REPOSITORY,
    PACIENTE_PORT,
    REPRESENTACION_REPOSITORY,
    REGISTRO_REPOSITORY,
    IdentidadVerificadaGuard,
  ],
})
export class IdentityModule {}
