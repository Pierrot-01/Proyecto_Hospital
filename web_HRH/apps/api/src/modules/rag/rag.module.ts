import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../shared/database/database.module';
import { IdentityModule } from '../identity/identity.module';
import { AppointmentsModule } from '../appointments/appointments.module';
import { RagController } from './presentation/controllers/rag.controller';
import { ConsultarAsistenteUseCase } from './application/use-cases/consultar-asistente.usecase';
import { ConsultarProximasCitasAsistenteUseCase } from './application/use-cases/consultar-proximas-citas-asistente.usecase';
import { KnowledgeBaseDrizzleRepository } from './infrastructure/persistence/knowledge-base.drizzle-repository';

@Module({
  imports: [DatabaseModule, IdentityModule, AppointmentsModule],
  controllers: [RagController],
  providers: [
    { provide: 'KnowledgeBaseRepository', useClass: KnowledgeBaseDrizzleRepository },
    ConsultarAsistenteUseCase,
    ConsultarProximasCitasAsistenteUseCase,
  ],
  exports: [ConsultarAsistenteUseCase, ConsultarProximasCitasAsistenteUseCase],
})
export class RagModule {}
