import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../shared/config/env.schema';
import { DatabaseModule } from '../../shared/database/database.module';
import { IdentityModule } from '../identity/identity.module';
import { AppointmentsModule } from '../appointments/appointments.module';
import { RagController } from './presentation/controllers/rag.controller';
import { ConsultarAsistenteUseCase } from './application/use-cases/consultar-asistente.usecase';
import { ConsultarProximasCitasAsistenteUseCase } from './application/use-cases/consultar-proximas-citas-asistente.usecase';
import { KnowledgeBaseDrizzleRepository } from './infrastructure/persistence/knowledge-base.drizzle-repository';
import { SembradorBaseConocimiento } from './infrastructure/persistence/sembrador-base-conocimiento';
import { GroqGeneradorAdapter } from './infrastructure/adapters/groq-generador.adapter';
import { GENERADOR_RESPUESTA } from './application/ports/generador-respuesta.port';

@Module({
  imports: [DatabaseModule, IdentityModule, AppointmentsModule],
  controllers: [RagController],
  providers: [
    { provide: 'KnowledgeBaseRepository', useClass: KnowledgeBaseDrizzleRepository },
    // Sin GROQ_API_KEY no hay redacción con IA: el asistente responde con el texto oficial.
    {
      provide: GENERADOR_RESPUESTA,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => {
        const clave = config.get('GROQ_API_KEY', { infer: true });
        return clave ? new GroqGeneradorAdapter(clave, config.get('GROQ_MODEL', { infer: true })) : null;
      },
    },
    SembradorBaseConocimiento,
    ConsultarAsistenteUseCase,
    ConsultarProximasCitasAsistenteUseCase,
  ],
  exports: [ConsultarAsistenteUseCase, ConsultarProximasCitasAsistenteUseCase],
})
export class RagModule {}
