import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DRIZZLE, type Database } from '../../../../shared/database/database.module';
import type { DatosPacienteRepresentacion, PacientePort } from '../../application/ports/paciente.port';
import { patients } from './schema';

@Injectable()
export class PacienteDrizzleAdapter implements PacientePort {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async findById(id: string): Promise<DatosPacienteRepresentacion | null> {
    const [row] = await this.db.select().from(patients).where(eq(patients.id, id)).limit(1);
    if (!row) return null;
    return {
      id: row.id,
      userId: row.userId,
      documentType: row.documentType,
      documentNumber: row.documentNumber,
      firstName: row.firstName,
      lastName: row.lastName,
      birthDate: new Date(row.birthDate),
      legalGuardianUserId: row.legalGuardianUserId,
    };
  }

  async findByUserId(userId: string): Promise<DatosPacienteRepresentacion | null> {
    const [row] = await this.db.select().from(patients).where(eq(patients.userId, userId)).limit(1);
    if (!row) return null;
    return {
      id: row.id,
      userId: row.userId,
      documentType: row.documentType,
      documentNumber: row.documentNumber,
      firstName: row.firstName,
      lastName: row.lastName,
      birthDate: new Date(row.birthDate),
      legalGuardianUserId: row.legalGuardianUserId,
    };
  }

  async findByDocumentNumber(documentNumber: string): Promise<DatosPacienteRepresentacion | null> {
    const [row] = await this.db
      .select()
      .from(patients)
      .where(eq(patients.documentNumber, documentNumber))
      .limit(1);
    if (!row) return null;
    return {
      id: row.id,
      userId: row.userId,
      documentType: row.documentType,
      documentNumber: row.documentNumber,
      firstName: row.firstName,
      lastName: row.lastName,
      birthDate: new Date(row.birthDate),
      legalGuardianUserId: row.legalGuardianUserId,
    };
  }
}
