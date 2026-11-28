export type SystemRole =
  | "Paciente"
  | "Representante autorizado"
  | "Agente de admisión"
  | "Personal de laboratorio"
  | "Personal de imágenes"
  | "Profesional validador"
  | "Profesional médico"
  | "Administrador"
  | "Auditor autorizado"

export type AccountStatus = "ACTIVA" | "SUSPENDIDA" | "BLOQUEADA"

export type UserAccount = {
  id: string
  code?: string
  documentType: "DNI" | "CE"
  documentNumber: string
  fullName: string
  email: string
  role: SystemRole
  status: AccountStatus
  password: string
  activeSessions: number
  failedAttempts: number
  lockedUntil: number | null
  lastLogin: string
  createdAt: string
  area?: string
  profile?: string
}

export type AuditAction =
  | "LOGIN_SUCCESS"
  | "LOGIN_FAILED"
  | "ACCOUNT_LOCKED"
  | "RESET_PASSWORD"
  | "RECOVERY_REQUESTED"
  | "ACCESS_CLINICAL_DATA"
  | "SIGN_REPORT"
  | "REJECT_REPORT"
  | "CHANGE_ROLE"
  | "CHANGE_STATUS"
  | "REVOKE_SESSION"
  | "CREATE_ACCOUNT"
  | "REPRESENTATION_APPROVED"
  | "REPRESENTATION_REJECTED"
  | "REPRESENTATION_REVOKED"
  | "AUDIT_QUERY"
  | "UNAUTHORIZED_ATTEMPT"

export type AuditOutcome = "EXITO" | "DENEGADO"

export type AuditEvent = {
  id: string
  userId: string
  userName: string
  userRole: string
  action: AuditAction
  resourceType: string
  resourceId: string
  outcome: AuditOutcome
  timestampUtc: string
  ipOrigin: string
  details: string
}

export type RecoveryToken = {
  email: string
  token: string
  status: "vigente" | "usado" | "vencido"
  createdAt: number
}

export const ALL_ROLES: SystemRole[] = [
  "Paciente",
  "Representante autorizado",
  "Agente de admisión",
  "Personal de laboratorio",
  "Personal de imágenes",
  "Profesional validador",
  "Profesional médico",
  "Administrador",
  "Auditor autorizado",
]

export function roleToProfile(role: SystemRole): { profile: string; area: string } {
  switch (role) {
    case "Administrador":
      return { profile: "admin", area: "Administración de cuentas y roles" }
    case "Auditor autorizado":
      return { profile: "auditor", area: "Auditoría del sistema" }
    case "Agente de admisión":
      return { profile: "admission", area: "Admisión y verificación familiar" }
    case "Personal de laboratorio":
      return { profile: "intake-lab", area: "Carga de laboratorio" }
    case "Personal de imágenes":
      return { profile: "intake-img", area: "Carga de imágenes" }
    case "Profesional validador":
      return { profile: "val-lab", area: "Validación facultativa" }
    case "Profesional médico":
      return { profile: "agenda", area: "Administración de agendas" }
    case "Paciente":
    case "Representante autorizado":
    default:
      return { profile: "patient", area: "Portal del paciente" }
  }
}

export const initialUnifiedAccounts: UserAccount[] = [
  {
    id: "usr-001",
    documentType: "DNI",
    documentNumber: "45872163",
    fullName: "Rosa Elena Quispe Huamán",
    email: "rosa.quispe@gmail.com",
    role: "Paciente",
    status: "ACTIVA",
    password: "Paciente1234",
    activeSessions: 1,
    failedAttempts: 0,
    lockedUntil: null,
    lastLogin: "18/11/2026 10:15",
    createdAt: "10/01/2026",
    area: "Portal del paciente",
    profile: "patient",
  },
  {
    id: "usr-002",
    code: "PER-0001",
    documentType: "DNI",
    documentNumber: "09482715",
    fullName: "Dra. Verónica Alarcón Ruiz",
    email: "valarcon@hospitalmercedes.gob.pe",
    role: "Profesional validador",
    status: "ACTIVA",
    password: "Demo12345678",
    activeSessions: 1,
    failedAttempts: 0,
    lockedUntil: null,
    lastLogin: "18/11/2026 09:30",
    createdAt: "15/01/2026",
    area: "Validación de laboratorio",
    profile: "val-lab",
  },
  {
    id: "usr-003",
    code: "PER-0002",
    documentType: "DNI",
    documentNumber: "08371946",
    fullName: "Dr. Fernando Ugaz Medina",
    email: "fugaz@hospitalmercedes.gob.pe",
    role: "Profesional validador",
    status: "ACTIVA",
    password: "Demo12345678",
    activeSessions: 0,
    failedAttempts: 0,
    lockedUntil: null,
    lastLogin: "17/11/2026 17:45",
    createdAt: "15/01/2026",
    area: "Validación de imágenes",
    profile: "val-img",
  },
  {
    id: "usr-004",
    code: "PER-0003",
    documentType: "DNI",
    documentNumber: "19283746",
    fullName: "Ana Torres",
    email: "atorres@hospitalmercedes.gob.pe",
    role: "Personal de laboratorio",
    status: "ACTIVA",
    password: "Demo12345678",
    activeSessions: 1,
    failedAttempts: 0,
    lockedUntil: null,
    lastLogin: "18/11/2026 08:00",
    createdAt: "01/02/2026",
    area: "Carga de laboratorio",
    profile: "intake-lab",
  },
  {
    id: "usr-005",
    code: "PER-0004",
    documentType: "DNI",
    documentNumber: "28374659",
    fullName: "Luis Rojas",
    email: "lrojas@hospitalmercedes.gob.pe",
    role: "Personal de imágenes",
    status: "ACTIVA",
    password: "Demo12345678",
    activeSessions: 1,
    failedAttempts: 0,
    lockedUntil: null,
    lastLogin: "18/11/2026 08:10",
    createdAt: "01/02/2026",
    area: "Carga de imágenes",
    profile: "intake-img",
  },
  {
    id: "usr-006",
    code: "PER-0005",
    documentType: "DNI",
    documentNumber: "37465829",
    fullName: "Elena Vargas",
    email: "evargas@hospitalmercedes.gob.pe",
    role: "Profesional médico",
    status: "ACTIVA",
    password: "Demo12345678",
    activeSessions: 1,
    failedAttempts: 0,
    lockedUntil: null,
    lastLogin: "18/11/2026 08:30",
    createdAt: "01/02/2026",
    area: "Administración de agendas",
    profile: "agenda",
  },
  {
    id: "usr-007",
    code: "PER-0006",
    documentType: "DNI",
    documentNumber: "46573829",
    fullName: "Ing. Carlos Morales",
    email: "cmorales@hospitalmercedes.gob.pe",
    role: "Administrador",
    status: "ACTIVA",
    password: "Demo12345678",
    activeSessions: 1,
    failedAttempts: 0,
    lockedUntil: null,
    lastLogin: "18/11/2026 07:45",
    createdAt: "01/01/2026",
    area: "Administración de cuentas y roles",
    profile: "admin",
  },
  {
    id: "usr-008",
    code: "PER-0007",
    documentType: "DNI",
    documentNumber: "57483920",
    fullName: "Lic. Patricia Ramos",
    email: "pramos@hospitalmercedes.gob.pe",
    role: "Auditor autorizado",
    status: "ACTIVA",
    password: "Demo12345678",
    activeSessions: 0,
    failedAttempts: 0,
    lockedUntil: null,
    lastLogin: "16/11/2026 14:20",
    createdAt: "05/01/2026",
    area: "Auditoría del sistema",
    profile: "auditor",
  },
  {
    id: "usr-009",
    code: "PER-0008",
    documentType: "DNI",
    documentNumber: "68392019",
    fullName: "Maritza Gómez",
    email: "mgomez@hospitalmercedes.gob.pe",
    role: "Agente de admisión",
    status: "ACTIVA",
    password: "Demo12345678",
    activeSessions: 1,
    failedAttempts: 0,
    lockedUntil: null,
    lastLogin: "18/11/2026 08:25",
    createdAt: "01/02/2026",
    area: "Admisión y verificación familiar",
    profile: "admission",
  },
]

export const initialUnifiedAuditEvents: AuditEvent[] = [
  {
    id: "aud-009",
    userId: "PER-0007",
    userName: "Lic. Patricia Ramos",
    userRole: "Auditor autorizado",
    action: "AUDIT_QUERY",
    resourceType: "audit_events",
    resourceId: "ALL",
    outcome: "EXITO",
    timestampUtc: "2026-11-18T15:20:12Z",
    ipOrigin: "192.168.10.45",
    details: "Consulta a la bitácora de auditoría forense (demostración).",
  },
  {
    id: "aud-008",
    userId: "PER-0001",
    userName: "Dra. Verónica Alarcón Ruiz",
    userRole: "Profesional validador",
    action: "SIGN_REPORT",
    resourceType: "diagnostic_result",
    resourceId: "LAB-2026-00841",
    outcome: "EXITO",
    timestampUtc: "2026-11-18T14:45:00Z",
    ipOrigin: "192.168.10.12",
    details: "Firma digital médica estampada con CMP 046218, RNE 023145 y PIN. Estado: VALIDADO.",
  },
  {
    id: "aud-007",
    userId: "45872163",
    userName: "Rosa Elena Quispe Huamán",
    userRole: "Paciente",
    action: "UNAUTHORIZED_ATTEMPT",
    resourceType: "diagnostic_result",
    resourceId: "LAB-2026-00999",
    outcome: "DENEGADO",
    timestampUtc: "2026-11-18T13:10:04Z",
    ipOrigin: "200.48.12.89",
    details: "Intento de acceso directo a informe clínico perteneciente a otro paciente.",
  },
  {
    id: "aud-006",
    userId: "PER-0006",
    userName: "Ing. Carlos Morales",
    userRole: "Administrador",
    action: "CHANGE_ROLE",
    resourceType: "user_account",
    resourceId: "usr-004",
    outcome: "EXITO",
    timestampUtc: "2026-11-18T12:00:22Z",
    ipOrigin: "192.168.10.5",
    details: "Asignación de rol 'Personal de laboratorio' al usuario Ana Torres.",
  },
  {
    id: "aud-005",
    userId: "PER-0002",
    userName: "Dr. Fernando Ugaz Medina",
    userRole: "Profesional validador",
    action: "REJECT_REPORT",
    resourceType: "diagnostic_result",
    resourceId: "IMG-DEMO-REV1",
    outcome: "EXITO",
    timestampUtc: "2026-11-18T11:30:15Z",
    ipOrigin: "192.168.10.18",
    details: "Devolución al servicio técnico por artefactos de movimiento. Motivo registrado.",
  },
  {
    id: "aud-004",
    userId: "78451236",
    userName: "Mateo Quispe Rojas (via Apoderado)",
    userRole: "Representante autorizado",
    action: "ACCESS_CLINICAL_DATA",
    resourceType: "diagnostic_result",
    resourceId: "IMG-2026-01934",
    outcome: "EXITO",
    timestampUtc: "2026-11-18T10:15:33Z",
    ipOrigin: "200.48.12.89",
    details: "Consulta autorizada de resultado radiográfico amparada en representación activa vigente.",
  },
  {
    id: "aud-003",
    userId: "DESCONOCIDO",
    userName: "Intento anónimo",
    userRole: "Invitado",
    action: "LOGIN_FAILED",
    resourceType: "auth_session",
    resourceId: "PER-0001",
    outcome: "DENEGADO",
    timestampUtc: "2026-11-18T09:05:10Z",
    ipOrigin: "181.65.23.11",
    details: "Contraseña incorrecta ingresada. Intento fallido.",
  },
  {
    id: "aud-002",
    userId: "PER-0003",
    userName: "Ana Torres",
    userRole: "Personal de laboratorio",
    action: "LOGIN_SUCCESS",
    resourceType: "auth_session",
    resourceId: "PER-0003",
    outcome: "EXITO",
    timestampUtc: "2026-11-18T08:00:02Z",
    ipOrigin: "192.168.10.24",
    details: "Inicio de sesión institucional exitoso con código PER-0003.",
  },
  {
    id: "aud-001",
    userId: "PER-0006",
    userName: "Ing. Carlos Morales",
    userRole: "Administrador",
    action: "REVOKE_SESSION",
    resourceType: "user_session",
    resourceId: "usr-005",
    outcome: "EXITO",
    timestampUtc: "2026-11-17T18:30:00Z",
    ipOrigin: "192.168.10.5",
    details: "Revocación de sesiones activas por mantenimiento.",
  },
]
