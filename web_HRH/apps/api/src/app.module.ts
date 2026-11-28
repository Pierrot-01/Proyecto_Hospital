import { type MiddlewareConsumer, Module, type NestModule } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { ConfigModule } from './shared/config/config.module';
import { DatabaseModule } from './shared/database/database.module';
import { LoggerModule } from './shared/logging/logger.module';
import { RedisModule } from './shared/redis/redis.module';
import { MinioModule } from './shared/storage/minio.module';
import { ProblemDetailsFilter } from './shared/http/problem-details.filter';
import { RequestIdMiddleware } from './shared/http/request-id.middleware';
import { IdentityModule } from './modules/identity/identity.module';
import { AppointmentsModule } from './modules/appointments/appointments.module';
import { DiagnosticsModule } from './modules/diagnostics/diagnostics.module';
import { RagModule } from './modules/rag/rag.module';

@Module({
  imports: [
    ConfigModule,
    LoggerModule,
    DatabaseModule,
    RedisModule,
    MinioModule,
    IdentityModule,
    AppointmentsModule,
    DiagnosticsModule,
    RagModule,
  ],
  providers: [
    RequestIdMiddleware,
    { provide: APP_FILTER, useClass: ProblemDetailsFilter },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestIdMiddleware).forRoutes('*');
  }
}
