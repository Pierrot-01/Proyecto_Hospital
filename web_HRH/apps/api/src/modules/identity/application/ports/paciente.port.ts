export interface DatosPacienteRepresentacion {
  id: string;
  userId: string | null;
  documentType: string;
  documentNumber: string;
  firstName: string;
  lastName: string;
  birthDate: Date;
  legalGuardianUserId: string | null;
}

export interface PacientePort {
  findById(id: string): Promise<DatosPacienteRepresentacion | null>;
  findByUserId(userId: string): Promise<DatosPacienteRepresentacion | null>;
  findByDocumentNumber(documentNumber: string): Promise<DatosPacienteRepresentacion | null>;
}
