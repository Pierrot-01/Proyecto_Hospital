import {
  type UserAccount,
  type AuditEvent,
  roleToProfile,
} from "./mockStore"
import type { Appointment } from "./appointments"
import type { Dependent } from "./Dependents"
import type { ResultCategory } from "./results"

export type Screen =
  | "home"
  | "staff"
  | "login"
  | "dependents"
  | "booking"
  | "appointments"
  | "results"
  | "viewer"

export const hashScreens: Record<string, Screen> = {
  "#p00": "home",
  "#p01": "login",
  "#p02": "dependents",
  "#p03": "booking",
  "#p04": "appointments",
  "#p05": "results",
  "#p06": "viewer",
  "#p07": "staff",
  "#p08": "staff",
}

export type PasswordRecoveryAuth = {
  id: string
  accountId: string
  email: string
  createdAt: number
  expiresAt: number
  status: "vigente" | "usado" | "vencido"
}

export type LoginResult = {
  ok: boolean
  error?: string
  account?: UserAccount
  updatedAccounts: UserAccount[]
  auditEvent: Omit<AuditEvent, "id" | "timestampUtc">
}

// ---------------------------------------------------------------------------
// 1. RECUPERACIÓN DE CONTRASEÑA
// ---------------------------------------------------------------------------

export function requestPasswordRecovery(
  email: string,
  accounts: UserAccount[],
  now: number = Date.now(),
): {
  genericMessage: string
  authorization: PasswordRecoveryAuth | null
  auditEvent: Omit<AuditEvent, "id" | "timestampUtc">
} {
  const normalized = email.toLowerCase().trim()
  const targetAccount = accounts.find((a) => a.email.toLowerCase().trim() === normalized)

  const genericMessage =
    "Si la cuenta y correo coinciden con nuestros registros, recibirá un enlace seguro de un solo uso con vigencia estricta de 15 minutos. Por seguridad, no se confirma la existencia de cuentas."

  if (!targetAccount) {
    return {
      genericMessage,
      authorization: null,
      auditEvent: {
        userId: "DESCONOCIDO",
        userName: "Solicitante externo",
        userRole: "Desconocido",
        action: "RECOVERY_REQUESTED",
        resourceType: "auth_credential",
        resourceId: "NO_MATCH",
        outcome: "EXITO",
        ipOrigin: "200.48.12.89",
        details:
          "Solicitud de recuperación de contraseña para correo no asociado a cuentas registradas. Mensaje genérico emitido sin generar autorización ni revelar existencia.",
      },
    }
  }

  const authorization: PasswordRecoveryAuth = {
    id: `tok-${now}-${Math.floor(Math.random() * 100000)}`,
    accountId: targetAccount.id,
    email: targetAccount.email,
    createdAt: now,
    expiresAt: now + 15 * 60 * 1000, // 15 minutos exactos
    status: "vigente",
  }

  return {
    genericMessage,
    authorization,
    auditEvent: {
      userId: targetAccount.code ?? targetAccount.documentNumber,
      userName: targetAccount.fullName,
      userRole: targetAccount.role,
      action: "RECOVERY_REQUESTED",
      resourceType: "auth_credential",
      resourceId: targetAccount.id,
      outcome: "EXITO",
      ipOrigin: "200.48.12.89",
      details: `Solicitud de recuperación de contraseña válida para cuenta ${targetAccount.fullName}. Autorización emitida con vigencia estricta de 15 minutos.`,
    },
  }
}

export function resetPasswordWithToken(
  auth: PasswordRecoveryAuth | null,
  newPassword: string,
  confirmPassword: string,
  accounts: UserAccount[],
  now: number = Date.now(),
): {
  ok: boolean
  error?: string
  updatedAccounts?: UserAccount[]
  consumedAuth?: PasswordRecoveryAuth
  auditEvent?: Omit<AuditEvent, "id" | "timestampUtc">
} {
  if (!auth || !auth.accountId) {
    return {
      ok: false,
      error: "Autorización de recuperación inexistente o no vinculada a una cuenta válida.",
    }
  }

  if (auth.status === "usado") {
    return {
      ok: false,
      error: "El enlace de recuperación ya fue utilizado (un solo uso). Solicite un nuevo enlace.",
    }
  }

  if (auth.status === "vencido" || now > auth.expiresAt) {
    return {
      ok: false,
      error: "El enlace de recuperación ha caducado por superar los 15 minutos de vigencia. Solicite un nuevo enlace.",
    }
  }

  if (newPassword.length < 12) {
    return {
      ok: false,
      error: "La contraseña debe contener al menos 12 caracteres.",
    }
  }

  if (newPassword !== confirmPassword) {
    return {
      ok: false,
      error: "Las contraseñas ingresadas no coinciden.",
    }
  }

  const currentAccount = accounts.find((a) => a.id === auth.accountId)
  if (!currentAccount) {
    return {
      ok: false,
      error: "No se encontró la cuenta asociada a la autorización de recuperación.",
    }
  }

  const updatedAccount: UserAccount = {
    ...currentAccount,
    password: newPassword,
    activeSessions: 0,
    failedAttempts: 0,
    lockedUntil: null,
    status: currentAccount.status,
  }

  const updatedAccounts = accounts.map((a) => (a.id === updatedAccount.id ? updatedAccount : a))
  const consumedAuth: PasswordRecoveryAuth = {
    ...auth,
    status: "usado",
  }

  return {
    ok: true,
    updatedAccounts,
    consumedAuth,
    auditEvent: {
      userId: currentAccount.code ?? currentAccount.documentNumber,
      userName: currentAccount.fullName,
      userRole: currentAccount.role,
      action: "RESET_PASSWORD",
      resourceType: "auth_credential",
      resourceId: currentAccount.id,
      outcome: "EXITO",
      ipOrigin: "200.48.12.89",
      details: `Restablecimiento de contraseña exitoso para ${currentAccount.fullName}. Token consumido a estado usado. Sesiones activas invalidadas. Estado administrativo previo preservado: ${currentAccount.status}.`,
    },
  }
}

// ---------------------------------------------------------------------------
// 2. AUTENTICACIÓN Y RESOLUCIÓN AUTORIZADA DE PANTALLA
// ---------------------------------------------------------------------------

export function attemptLogin(
  identifier: string,
  password: string,
  accessType: "patient" | "staff",
  accounts: UserAccount[],
  now: number = Date.now(),
): LoginResult {
  const trimmed = identifier.trim()
  let account: UserAccount | undefined

  if (accessType === "staff") {
    const code = trimmed.toUpperCase()
    // Buscar por código institucional o DNI
    account = accounts.find(
      (item) => (item.code && item.code.toUpperCase() === code) || item.documentNumber === trimmed,
    )
  } else {
    account = accounts.find(
      (item) => item.documentNumber === trimmed && (item.role === "Paciente" || item.role === "Representante autorizado"),
    )
  }

  if (!account) {
    return {
      ok: false,
      error: "No se pudo iniciar sesión. Credenciales no válidas.",
      updatedAccounts: accounts,
      auditEvent: {
        userId: trimmed || "DESCONOCIDO",
        userName: "Intento no identificado",
        userRole: accessType === "staff" ? "Personal" : "Paciente",
        action: "LOGIN_FAILED",
        resourceType: "auth_session",
        resourceId: trimmed || "UNKNOWN",
        outcome: "DENEGADO",
        ipOrigin: "181.65.23.11",
        details: `Intento de acceso con credencial desconocida: ${trimmed}.`,
      },
    }
  }

  // 1. Bloqueo administrativo o suspensión
  if (account.status === "BLOQUEADA" || account.status === "SUSPENDIDA") {
    return {
      ok: false,
      error: "Acceso denegado: La cuenta se encuentra inactiva o bloqueada por la administración. Comuníquese con el hospital.",
      updatedAccounts: accounts,
      auditEvent: {
        userId: account.code ?? account.documentNumber,
        userName: account.fullName,
        userRole: account.role,
        action: "LOGIN_FAILED",
        resourceType: "auth_session",
        resourceId: account.id,
        outcome: "DENEGADO",
        ipOrigin: "181.65.23.11",
        details: `Intento de acceso a cuenta con estado administrativo ${account.status}: ${account.fullName}.`,
      },
    }
  }

  // 2. Bloqueo temporal por intentos
  let currentFailedAttempts = account.failedAttempts || 0

  if (account.lockedUntil) {
    if (now < account.lockedUntil) {
      const remainingMinutes = Math.ceil((account.lockedUntil - now) / 60000)
      return {
        ok: false,
        error: `Cuenta bloqueada temporalmente por 15 minutos tras acumular intentos fallidos. Intente nuevamente en ${remainingMinutes} minuto(s).`,
        updatedAccounts: accounts,
        auditEvent: {
          userId: account.code ?? account.documentNumber,
          userName: account.fullName,
          userRole: account.role,
          action: "LOGIN_FAILED",
          resourceType: "auth_session",
          resourceId: account.id,
          outcome: "DENEGADO",
          ipOrigin: "181.65.23.11",
          details: `Intento de acceso rechazado durante período de bloqueo temporal de 15 minutos para ${account.fullName}.`,
        },
      }
    } else {
      currentFailedAttempts = 0
    }
  }

  // 3. Verificación de contraseña
  if (account.password !== password) {
    const nextFailures = currentFailedAttempts + 1
    if (nextFailures >= 5) {
      const lockedAccount: UserAccount = {
        ...account,
        failedAttempts: nextFailures,
        lockedUntil: now + 15 * 60 * 1000,
      }
      const updatedAccounts = accounts.map((a) => (a.id === lockedAccount.id ? lockedAccount : a))
      return {
        ok: false,
        error: "Cuenta bloqueada temporalmente por 15 minutos tras acumular 5 intentos fallidos consecutivos. Evento registrado.",
        updatedAccounts,
        auditEvent: {
          userId: account.code ?? account.documentNumber,
          userName: account.fullName,
          userRole: account.role,
          action: "ACCOUNT_LOCKED",
          resourceType: "auth_session",
          resourceId: account.id,
          outcome: "DENEGADO",
          ipOrigin: "181.65.23.11",
          details: `Bloqueo temporal de cuenta por 15 minutos tras 5 intentos fallidos consecutivos para ${account.fullName}.`,
        },
      }
    } else {
      const updatedAccount: UserAccount = {
        ...account,
        failedAttempts: nextFailures,
        lockedUntil: null,
      }
      const updatedAccounts = accounts.map((a) => (a.id === updatedAccount.id ? updatedAccount : a))
      return {
        ok: false,
        error: `Credenciales no válidas. Mensaje genérico de seguridad (Intento fallido ${nextFailures}/5).`,
        updatedAccounts,
        auditEvent: {
          userId: account.code ?? account.documentNumber,
          userName: account.fullName,
          userRole: account.role,
          action: "LOGIN_FAILED",
          resourceType: "auth_session",
          resourceId: account.id,
          outcome: "DENEGADO",
          ipOrigin: "181.65.23.11",
          details: `Contraseña no válida ingresada para ${account.fullName} (Intento ${nextFailures}/5).`,
        },
      }
    }
  }

  // Inicio de sesión exitoso
  const loggedInAccount: UserAccount = {
    ...account,
    failedAttempts: 0,
    lockedUntil: null,
    activeSessions: (account.activeSessions || 0) + 1,
    lastLogin: new Date(now).toLocaleString("es-PE"),
  }
  const updatedAccounts = accounts.map((a) => (a.id === loggedInAccount.id ? loggedInAccount : a))

  return {
    ok: true,
    account: loggedInAccount,
    updatedAccounts,
    auditEvent: {
      userId: account.code ?? account.documentNumber,
      userName: account.fullName,
      userRole: account.role,
      action: "LOGIN_SUCCESS",
      resourceType: "auth_session",
      resourceId: account.id,
      outcome: "EXITO",
      ipOrigin: accessType === "staff" ? "192.168.10.24" : "200.48.12.89",
      details: `Inicio de sesión exitoso con rol ${account.role} para ${account.fullName}.`,
    },
  }
}

/**
 * Resuelve el destino inicial autorizado exclusivamente por identidad y rol,
 * NUNCA por la pestaña seleccionada en el formulario de login.
 */
export function resolveAuthorizedScreen(account: UserAccount | null): Screen {
  if (!account || account.status !== "ACTIVA" || (account.activeSessions ?? 0) <= 0) {
    return "login"
  }
  if (account.role === "Paciente" || account.role === "Representante autorizado") {
    return "dependents"
  }
  const isStaff = [
    "Administrador",
    "Auditor autorizado",
    "Agente de admisión",
    "Personal de laboratorio",
    "Personal de imágenes",
    "Profesional validador",
    "Profesional médico",
  ].includes(account.role)

  if (isStaff) {
    return "staff"
  }
  return "login"
}

// ---------------------------------------------------------------------------
// 3. IDENTIDAD DE SESIÓN Y AUTORIZACIÓN DE PANTALLAS Y ACCIONES CLÍNICAS
// ---------------------------------------------------------------------------

export function isScreenAuthorized(
  screen: Screen,
  account: UserAccount | null,
): { authorized: boolean; redirect: Screen } {
  if (screen === "home" || screen === "login") {
    return { authorized: true, redirect: screen }
  }

  if (!account || account.status !== "ACTIVA" || (account.activeSessions ?? 0) <= 0) {
    return { authorized: false, redirect: "login" }
  }

  // Pantallas del portal de pacientes
  const patientScreens: Screen[] = ["dependents", "booking", "appointments", "results", "viewer"]
  if (patientScreens.includes(screen)) {
    if (account.role === "Paciente" || account.role === "Representante autorizado") {
      return { authorized: true, redirect: screen }
    }
    // Personal del hospital intentando acceder a pantallas de paciente
    return { authorized: false, redirect: "staff" }
  }

  // Pantalla staff
  if (screen === "staff") {
    const isStaffRole = [
      "Administrador",
      "Auditor autorizado",
      "Agente de admisión",
      "Personal de laboratorio",
      "Personal de imágenes",
      "Profesional validador",
      "Profesional médico",
    ].includes(account.role)

    if (isStaffRole) {
      return { authorized: true, redirect: "staff" }
    }
    // Paciente intentando acceder a staff (#p07 / #p08)
    return { authorized: false, redirect: "dependents" }
  }

  return { authorized: false, redirect: "login" }
}

export type ClinicalCapability = "intake" | "validate"

/**
 * Matriz estricta de autorización para operaciones clínicas (laboratorio e imágenes).
 * Un perfil desconocido, ausente o incompatible recibe acceso denegado.
 */
export function canPerformClinicalAction(
  user: UserAccount | null | undefined,
  category: ResultCategory,
  capability: ClinicalCapability,
): { authorized: boolean; reason?: string } {
  if (!user || user.status !== "ACTIVA" || (user.activeSessions ?? 0) <= 0) {
    return { authorized: false, reason: "Usuario no autenticado, inactivo o sin sesión activa." }
  }

  // Pacientes jamás tienen acceso a acciones clínicas
  if (user.role === "Paciente" || user.role === "Representante autorizado") {
    return {
      authorized: false,
      reason: "Acceso denegado: Los pacientes no tienen autorización para operar la bandeja clínica.",
    }
  }

  // Administrador y Auditor no realizan acciones clínicas operativas
  if (user.role === "Administrador" || user.role === "Auditor autorizado") {
    return {
      authorized: false,
      reason: `Acceso denegado: El rol ${user.role} no cuenta con permisos clínicos de ${capability === "intake" ? "carga" : "validación"} de estudios.`,
    }
  }

  // Admisión y Médico de agenda tampoco operan bandejas diagnósticas
  if (user.role === "Agente de admisión" || user.role === "Profesional médico") {
    return {
      authorized: false,
      reason: `Acceso denegado: El rol ${user.role} no opera la bandeja de estudios diagnósticos.`,
    }
  }

  // Capacidad de Carga Técnica (intake)
  if (capability === "intake") {
    if (category === "laboratory") {
      if (user.role === "Personal de laboratorio") {
        return { authorized: true }
      }
      return {
        authorized: false,
        reason: "Acceso denegado: Solo el personal de laboratorio puede cargar estudios de laboratorio.",
      }
    }
    if (category === "imaging") {
      if (user.role === "Personal de imágenes") {
        return { authorized: true }
      }
      return {
        authorized: false,
        reason: "Acceso denegado: Solo el personal de imágenes puede cargar placas y estudios de radiología.",
      }
    }
  }

  // Capacidad de Validación Facultativa (firma y devolución)
  if (capability === "validate") {
    if (user.role !== "Profesional validador") {
      return {
        authorized: false,
        reason: "Acceso denegado: El personal técnico no posee facultades para firmar, publicar ni devolver estudios médicos (SDD 005).",
      }
    }

    if (category === "laboratory") {
      if (user.profile === "val-lab" || user.area?.toLowerCase().includes("laboratorio")) {
        return { authorized: true }
      }
      return {
        authorized: false,
        reason: "Acceso denegado: Este profesional validador no está autorizado para dictaminar en el área de Laboratorio.",
      }
    }

    if (category === "imaging") {
      if (
        user.profile === "val-img" ||
        user.area?.toLowerCase().includes("imágenes") ||
        user.area?.toLowerCase().includes("radiología")
      ) {
        return { authorized: true }
      }
      return {
        authorized: false,
        reason: "Acceso denegado: Este profesional validador no está autorizado para dictaminar en el área de Imágenes/Radiología.",
      }
    }
  }

  return { authorized: false, reason: "Acceso denegado: Perfil o acción clínica incompatible." }
}

// ---------------------------------------------------------------------------
// 4. VALIDACIÓN ESTRICTA DE CALENDARIO Y VIGENCIA (startsAt <= now < endsAt)
// ---------------------------------------------------------------------------

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || (year % 400 === 0)
}

export function daysInMonth(year: number, month: number): number {
  if (month < 1 || month > 12) return 0
  switch (month) {
    case 1:
    case 3:
    case 5:
    case 7:
    case 8:
    case 10:
    case 12:
      return 31
    case 4:
    case 6:
    case 9:
    case 11:
      return 30
    case 2:
      return isLeapYear(year) ? 29 : 28
    default:
      return 0
  }
}

export type StrictDateParseResult = {
  valid: boolean
  error?: string
  timestampMs?: number
  isoUtc?: string
}

/**
 * Valida estrictamente el formato y la existencia real del día, mes y año.
 * Rechaza normalización automática de Date (ej. 31 de febrero), texto sobrante y formatos ambiguos.
 *
 * Conversión documentada:
 * - Si es solo fecha ISO (AAAA-MM-DD):
 *   - Inicio (isEndOfDay=false): 00:00:00.000Z
 *   - Término (isEndOfDay=true): 23:59:59.999Z
 * - Si es fecha-hora ISO con zona horaria (AAAA-MM-DDTHH:mm:ssZ o con offset):
 *   - Se convierte directamente a epoch milisegundos en UTC.
 */
export function parseStrictCalendarDate(
  dateStr: unknown,
  isEndOfDay: boolean = false,
): StrictDateParseResult {
  if (!dateStr || typeof dateStr !== "string" || !dateStr.trim()) {
    return { valid: false, error: "Fecha ausente o vacía." }
  }

  const str = dateStr.trim()

  const dateOnlyMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  const dateTimeMatch = str.match(
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:?\d{2})$/,
  )

  if (!dateOnlyMatch && !dateTimeMatch) {
    return {
      valid: false,
      error: "Formato de fecha inválido. Utilice formato ISO interoperable (AAAA-MM-DD o AAAA-MM-DDTHH:mm:ssZ).",
    }
  }

  const m = dateOnlyMatch || dateTimeMatch!
  const year = parseInt(m[1], 10)
  const month = parseInt(m[2], 10)
  const day = parseInt(m[3], 10)

  if (month < 1 || month > 12) {
    return { valid: false, error: `Mes ${month} inválido (debe encontrarse entre 01 y 12).` }
  }

  const maxDays = daysInMonth(year, month)
  if (day < 1 || day > maxDays) {
    return {
      valid: false,
      error: `Día ${day} inexistente en el calendario para el mes ${month} del año ${year} (máximo ${maxDays} días).`,
    }
  }

  if (dateTimeMatch) {
    const hour = parseInt(dateTimeMatch[4], 10)
    const minute = parseInt(dateTimeMatch[5], 10)
    const second = dateTimeMatch[6] ? parseInt(dateTimeMatch[6], 10) : 0

    if (hour < 0 || hour > 23 || minute < 0 || minute > 59 || second < 0 || second > 59) {
      return { valid: false, error: "Horas, minutos o segundos fuera de rango válido." }
    }

    const parsedMs = Date.parse(str)
    if (isNaN(parsedMs)) {
      return { valid: false, error: "Fecha y hora ISO no parseables." }
    }

    return {
      valid: true,
      timestampMs: parsedMs,
      isoUtc: new Date(parsedMs).toISOString(),
    }
  }

  // Date only: asignar límites de día en UTC
  const timestampMs = isEndOfDay
    ? Date.UTC(year, month - 1, day, 23, 59, 59, 999)
    : Date.UTC(year, month - 1, day, 0, 0, 0, 0)

  return {
    valid: true,
    timestampMs,
    isoUtc: new Date(timestampMs).toISOString(),
  }
}

/**
 * Valida el intervalo de vigencia [startsAt, endsAt) conforme al contrato SDD 001.
 * Exige endsAt > startsAt.
 */
export function validateRepresentationInterval(
  startsAtStr: string,
  endsAtStr: string,
): {
  valid: boolean
  startsAtMs?: number
  endsAtMs?: number
  startsAtIso?: string
  endsAtIso?: string
  error?: string
} {
  if (!startsAtStr || !startsAtStr.trim()) {
    return { valid: false, error: "Fecha de inicio de vigencia (startsAt) ausente o vacía." }
  }
  if (!endsAtStr || !endsAtStr.trim()) {
    return { valid: false, error: "Fecha de término de vigencia (endsAt) ausente o vacía." }
  }

  const startRes = parseStrictCalendarDate(startsAtStr, false)
  if (!startRes.valid) {
    return { valid: false, error: `Error en fecha de inicio: ${startRes.error}` }
  }

  const endRes = parseStrictCalendarDate(endsAtStr, true)
  if (!endRes.valid) {
    return { valid: false, error: `Error en fecha de término: ${endRes.error}` }
  }

  if (endRes.timestampMs! <= startRes.timestampMs!) {
    return {
      valid: false,
      error: "La fecha/hora de término de vigencia (endsAt) debe ser estrictamente posterior a la de inicio (startsAt).",
    }
  }

  return {
    valid: true,
    startsAtMs: startRes.timestampMs,
    endsAtMs: endRes.timestampMs,
    startsAtIso: startRes.isoUtc,
    endsAtIso: endRes.isoUtc,
  }
}

/**
 * Comprueba de forma estricta la vigencia de representación delegada.
 * Aplica el intervalo startsAt <= now < endsAt.
 * Sin alternativa permisiva para datos antiguos sin vigencia válida.
 */
export function isRepresentationValid(dependent: Dependent, now: number = Date.now()): boolean {
  if (!dependent) return false
  if (dependent.status !== "active") return false
  if (!dependent.verification) return false

  const startsAtStr = dependent.verification.startsAt
  const endsAtStr = dependent.verification.endsAt ?? dependent.verification.validUntil

  if (!startsAtStr || !endsAtStr) return false

  const interval = validateRepresentationInterval(startsAtStr, endsAtStr)
  if (!interval.valid) return false

  // Intervalo estricto: startsAt <= now < endsAt
  if (now < interval.startsAtMs!) return false
  if (now >= interval.endsAtMs!) return false

  return true
}

export function validateAuthorizedValidity(
  startsAtOrSingle: string,
  endsAtOrNow?: string | number,
  nowParam?: number,
): { valid: boolean; error?: string; timestamp?: number } {
  if (!startsAtOrSingle || !startsAtOrSingle.trim()) {
    return {
      valid: false,
      error: "La fecha de vigencia autorizada es obligatoria. Ingrese la fecha del documento probatorio.",
    }
  }

  // Soporte de firma de intervalo (startsAt, endsAt)
  if (typeof endsAtOrNow === "string") {
    const res = validateRepresentationInterval(startsAtOrSingle, endsAtOrNow)
    if (!res.valid) {
      return { valid: false, error: res.error }
    }
    return { valid: true, timestamp: res.endsAtMs }
  }

  // Soporte de validación de fecha única con control de ahora
  const now = typeof endsAtOrNow === "number" ? endsAtOrNow : (nowParam ?? Date.now())
  const parsed = parseStrictCalendarDate(startsAtOrSingle, true)
  if (!parsed.valid) {
    return { valid: false, error: parsed.error }
  }

  const todayStart = new Date(now)
  todayStart.setUTCHours(0, 0, 0, 0)
  if (parsed.timestampMs! < todayStart.getTime()) {
    return {
      valid: false,
      error: "La vigencia autorizada no puede encontrarse en el pasado respecto a la fecha de evaluación.",
    }
  }

  return { valid: true, timestamp: parsed.timestampMs }
}

// ---------------------------------------------------------------------------
// 5. REGRESIONES: CITAS DUPLICADAS, PLACAS RADIOLÓGICAS Y ASISTENTE
// ---------------------------------------------------------------------------

export function checkDuplicateAppointment(
  patientId: string,
  specialtyName: string,
  date: string,
  appointments: Appointment[],
): boolean {
  return appointments.some(
    (a) =>
      a.patientId === patientId &&
      a.specialty.toLowerCase() === specialtyName.toLowerCase() &&
      a.date === date &&
      a.status === "PROGRAMADA",
  )
}

export function retainRadiologyAssets(
  activeStudy:
    | {
        photos?: File[]
        images?: Array<{
          id: string
          label: string
          fileName: string
          fileSize: string
          view: "pa" | "lateral"
          file?: File
        }>
      }
    | undefined,
  newPhotos: File[],
  studyId: string = "study",
): {
  retainedPhotos: File[]
  images: Array<{
    id: string
    label: string
    fileName: string
    fileSize: string
    view: "pa" | "lateral"
    file?: File
  }>
} {
  const retainedPhotos = newPhotos.length ? newPhotos : (activeStudy?.photos ?? [])
  const images = newPhotos.length
    ? newPhotos.map((file, i) => ({
        id: `${studyId}-${i}`,
        label: file.name,
        fileName: file.name,
        fileSize: (file.size / 1024).toFixed(0) + " KB",
        view: "pa" as const,
        file,
      }))
    : (activeStudy?.images ?? [])

  return {
    retainedPhotos,
    images,
  }
}

export function processAssistantQuery(
  q: string,
  appointments: Appointment[],
  signedIn: boolean,
  degradedMode: boolean,
  titularId: string = "45872163",
): { answer: string; emergency: boolean; source?: string; booking?: boolean } {
  if (!q.trim()) {
    return { answer: "", emergency: false }
  }

  const key = q
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")

  if (
    /emergencia|dolor (de |en el )?pecho|perdida de conciencia|dificultad para respirar|disnea/.test(
      key,
    )
  ) {
    return {
      emergency: true,
      answer:
        "Alerta de Emergencia: Ante síntomas de riesgo vital (dolor opresivo de pecho, disnea severa o pérdida de conciencia), diríjase de inmediato al Servicio de Emergencias presencial del hospital.",
    }
  }

  if (/mis citas|mi cita|proxima cita/.test(key)) {
    const own = appointments.filter((a) => a.patientId === titularId && a.status === "PROGRAMADA")
    const answer = !signedIn
      ? "Inicia sesión para consultar tus citas."
      : own.length
        ? own.map((a) => `${a.specialty} · ${a.date} · ${a.time} · ${a.room}`).join("\n")
        : "No tienes citas programadas como titular."
    return { answer, emergency: false }
  }

  if (/antibiotico|medicamento|diagnost|receta|pastilla|dosis/.test(key)) {
    return {
      emergency: false,
      answer:
        "Para diagnóstico o prescripción de tratamiento farmacológico debe solicitar una evaluación médica presencial. Este asistente no reemplaza al médico ni receta medicamentos.",
    }
  }

  if (degradedMode) {
    return {
      emergency: false,
      answer:
        "Aviso del sistema: El servicio de guías clínicas institucionales se encuentra temporalmente fuera de línea (modo degradado). La consulta local de citas y las orientaciones de urgencia permanecen disponibles.",
    }
  }

  if (/preparacion|examen|laboratorio|ayuno|sangre|orina|muestra/.test(key)) {
    return {
      emergency: false,
      answer:
        "Información institucional de preparación pendiente de validación oficial. Por favor, consulte las indicaciones directamente en ventanilla de Admisión o con su médico tratante.",
      source: "Información pendiente de validación institucional",
    }
  }

  if (/traumatolog|lumbar|espalda|hueso|fractura/.test(key)) {
    return {
      emergency: false,
      booking: true,
      answer:
        "Para molestias musculoesqueléticas o lumbares, puedes consultar la disponibilidad en Traumatología y Ortopedia.",
      source: "Catálogo de demostración · Hospital Las Mercedes",
    }
  }

  if (/reserv|sacar cita|agendar/.test(key)) {
    return {
      emergency: false,
      booking: true,
      answer:
        "Puedes elegir especialidad (catálogo de demostración de 24 especialidades), profesional y horario en la sección de reserva de citas.",
    }
  }

  return {
    emergency: false,
    answer:
      "No tengo una guía institucional verificada para esa consulta. Puedes consultar en Admisión.",
  }
}
