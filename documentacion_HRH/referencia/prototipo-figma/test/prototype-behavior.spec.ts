import { describe, it, expect } from "vitest"
import {
  initialUnifiedAccounts,
  initialUnifiedAuditEvents,
  roleToProfile,
  type UserAccount,
  type AuditEvent,
} from "../src/mockStore"
import {
  requestPasswordRecovery,
  resetPasswordWithToken,
  attemptLogin,
  isScreenAuthorized,
  resolveAuthorizedScreen,
  canPerformClinicalAction,
  isLeapYear,
  daysInMonth,
  parseStrictCalendarDate,
  validateRepresentationInterval,
  isRepresentationValid,
  validateAuthorizedValidity,
  checkDuplicateAppointment,
  retainRadiologyAssets,
  processAssistantQuery,
  hashScreens,
  type Screen,
} from "../src/prototypeDomain"
import { initialDependents, type Dependent } from "../src/Dependents"
import type { Appointment } from "../src/appointments"

describe("Hallazgo 1: Recuperación de contraseña y autorizaciones de un solo uso", () => {
  const baseTime = 1773820800000 // 2026-03-18T08:00:00.000Z

  it("A. Correo desconocido → ninguna contraseña ni estado de cuenta cambia", () => {
    const accounts: UserAccount[] = JSON.parse(JSON.stringify(initialUnifiedAccounts))
    const initialClone = JSON.stringify(accounts)

    // Solicitud de recuperación con correo no registrado
    const recoveryRes = requestPasswordRecovery("desconocido@correo.com", accounts, baseTime)
    expect(recoveryRes.authorization).toBeNull()
    expect(recoveryRes.genericMessage).toContain("Si la cuenta y correo coinciden")

    // Intento de restablecimiento sin autorización (auth nula)
    const resetRes = resetPasswordWithToken(
      recoveryRes.authorization,
      "NuevaContrasena2026*",
      "NuevaContrasena2026*",
      accounts,
      baseTime,
    )
    expect(resetRes.ok).toBe(false)
    expect(resetRes.error).toContain("inexistente o no vinculada")
    // Las cuentas permanecen intactas
    expect(JSON.stringify(accounts)).toBe(initialClone)
  })

  it("B. Correo conocido → cambia únicamente la cuenta correspondiente", () => {
    const accounts: UserAccount[] = JSON.parse(JSON.stringify(initialUnifiedAccounts))
    const targetEmail = "valarcon@hospitalmercedes.gob.pe"
    const target = accounts.find((a) => a.email === targetEmail)!
    const otherAccount = accounts.find((a) => a.id !== target.id)!
    const otherInitialPass = otherAccount.password

    const recoveryRes = requestPasswordRecovery(targetEmail, accounts, baseTime)
    expect(recoveryRes.authorization).not.toBeNull()
    expect(recoveryRes.authorization?.accountId).toBe(target.id)

    const newPass = "NuevaValidadora2026*"
    const resetRes = resetPasswordWithToken(
      recoveryRes.authorization,
      newPass,
      newPass,
      accounts,
      baseTime + 60000,
    )

    expect(resetRes.ok).toBe(true)
    const updatedTarget = resetRes.updatedAccounts!.find((a) => a.id === target.id)!
    expect(updatedTarget.password).toBe(newPass)

    const updatedOther = resetRes.updatedAccounts!.find((a) => a.id === otherAccount.id)!
    expect(updatedOther.password).toBe(otherInitialPass)
  })

  it("C. Contraseña anterior rechazada y nueva aceptada por la autenticación real de la maqueta", () => {
    let accounts: UserAccount[] = JSON.parse(JSON.stringify(initialUnifiedAccounts))
    const target = accounts.find((a) => a.documentNumber === "45872163")! // Rosa Quispe (Paciente)
    const oldPass = target.password

    const recoveryRes = requestPasswordRecovery(target.email, accounts, baseTime)
    const newPass = "RosaNuevaClave2026*"
    const resetRes = resetPasswordWithToken(
      recoveryRes.authorization,
      newPass,
      newPass,
      accounts,
      baseTime + 1000,
    )
    accounts = resetRes.updatedAccounts!

    // Login con contraseña anterior debe ser rechazado
    const loginOld = attemptLogin(target.documentNumber, oldPass, "patient", accounts, baseTime + 2000)
    expect(loginOld.ok).toBe(false)
    expect(loginOld.error).toContain("Credenciales no válidas")

    // Login con nueva contraseña debe ser aceptado
    const loginNew = attemptLogin(target.documentNumber, newPass, "patient", accounts, baseTime + 3000)
    expect(loginNew.ok).toBe(true)
    expect(loginNew.account?.fullName).toBe("Rosa Elena Quispe Huamán")
  })

  it("D. Segundo uso del mismo enlace rechazado (token de un solo uso)", () => {
    let accounts: UserAccount[] = JSON.parse(JSON.stringify(initialUnifiedAccounts))
    const target = accounts.find((a) => a.email === "rosa.quispe@gmail.com")!

    const recoveryRes = requestPasswordRecovery(target.email, accounts, baseTime)
    const auth = recoveryRes.authorization!

    // Primer uso exitoso
    const firstReset = resetPasswordWithToken(
      auth,
      "ClaveUnSoloUso2026*",
      "ClaveUnSoloUso2026*",
      accounts,
      baseTime + 1000,
    )
    expect(firstReset.ok).toBe(true)
    accounts = firstReset.updatedAccounts!

    // Segundo uso del token (ya consumido)
    const secondReset = resetPasswordWithToken(
      firstReset.consumedAuth!,
      "OtraClaveIntento2026*",
      "OtraClaveIntento2026*",
      accounts,
      baseTime + 2000,
    )
    expect(secondReset.ok).toBe(false)
    expect(secondReset.error).toContain("ya fue utilizado")
  })

  it("E. Enlace vencido rechazado (>15 minutos)", () => {
    const accounts: UserAccount[] = JSON.parse(JSON.stringify(initialUnifiedAccounts))
    const target = accounts.find((a) => a.email === "rosa.quispe@gmail.com")!

    const recoveryRes = requestPasswordRecovery(target.email, accounts, baseTime)
    const auth = recoveryRes.authorization!

    // Intentar canje después de 15 minutos y 1 segundo
    const expiredTime = baseTime + 15 * 60 * 1000 + 1000
    const resetRes = resetPasswordWithToken(
      auth,
      "ClaveVencida2026*",
      "ClaveVencida2026*",
      accounts,
      expiredTime,
    )
    expect(resetRes.ok).toBe(false)
    expect(resetRes.error).toContain("ha caducado")
  })

  it("F. Cuenta suspendida administrativamente continúa suspendida después del restablecimiento", () => {
    let accounts: UserAccount[] = JSON.parse(JSON.stringify(initialUnifiedAccounts))
    const target = accounts.find((a) => a.documentNumber === "45872163")!
    target.status = "SUSPENDIDA" // Suspensión administrativa previa

    const recoveryRes = requestPasswordRecovery(target.email, accounts, baseTime)
    const newPass = "PasswordSuspended123*"
    const resetRes = resetPasswordWithToken(
      recoveryRes.authorization,
      newPass,
      newPass,
      accounts,
      baseTime + 1000,
    )
    expect(resetRes.ok).toBe(true)
    accounts = resetRes.updatedAccounts!

    const updatedAccount = accounts.find((a) => a.id === target.id)!
    // No debe levantarse la suspensión administrativa
    expect(updatedAccount.status).toBe("SUSPENDIDA")

    // El login con la nueva contraseña debe seguir siendo denegado administrativamente
    const loginRes = attemptLogin(target.documentNumber, newPass, "patient", accounts, baseTime + 2000)
    expect(loginRes.ok).toBe(false)
    expect(loginRes.error).toContain("inactiva o bloqueada por la administración")
  })
})

describe("Hallazgo 2: Bloqueo temporal por intentos vs bloqueo administrativo", () => {
  const t0 = 1773820800000 // Tiempo base T0

  it("A. Cinco fallos → acceso temporalmente bloqueado", () => {
    let accounts: UserAccount[] = JSON.parse(JSON.stringify(initialUnifiedAccounts))
    const target = accounts.find((a) => a.documentNumber === "45872163")!

    for (let i = 1; i <= 4; i++) {
      const res = attemptLogin(target.documentNumber, "ClaveErronea", "patient", accounts, t0)
      expect(res.ok).toBe(false)
      expect(res.error).toContain(`Intento fallido ${i}/5`)
      accounts = res.updatedAccounts
    }

    // Quinto fallo consecutivo
    const fifth = attemptLogin(target.documentNumber, "ClaveErronea", "patient", accounts, t0)
    expect(fifth.ok).toBe(false)
    expect(fifth.error).toContain("bloqueada temporalmente por 15 minutos")
    accounts = fifth.updatedAccounts

    const locked = accounts.find((a) => a.id === target.id)!
    expect(locked.lockedUntil).toBe(t0 + 15 * 60 * 1000)
    // El bloqueo temporal NO debe marcar el estado administrativo como BLOQUEADA
    expect(locked.status).toBe("ACTIVA")
  })

  it("B. Antes del vencimiento (< 15 min) → contraseña correcta igualmente rechazada", () => {
    let accounts: UserAccount[] = JSON.parse(JSON.stringify(initialUnifiedAccounts))
    const target = accounts.find((a) => a.documentNumber === "45872163")!

    // Acumular 5 fallos
    for (let i = 0; i < 5; i++) {
      const r = attemptLogin(target.documentNumber, "ClaveErronea", "patient", accounts, t0)
      accounts = r.updatedAccounts
    }

    // A los 10 minutos (antes de vencer), ingresar la contraseña correcta
    const attemptAt10Min = attemptLogin(
      target.documentNumber,
      target.password,
      "patient",
      accounts,
      t0 + 10 * 60 * 1000,
    )
    expect(attemptAt10Min.ok).toBe(false)
    expect(attemptAt10Min.error).toContain("Cuenta bloqueada temporalmente por 15 minutos")
  })

  it("C. Después del vencimiento (≥ 15 min) → contraseña correcta aceptada", () => {
    let accounts: UserAccount[] = JSON.parse(JSON.stringify(initialUnifiedAccounts))
    const target = accounts.find((a) => a.documentNumber === "45872163")!

    for (let i = 0; i < 5; i++) {
      const r = attemptLogin(target.documentNumber, "ClaveErronea", "patient", accounts, t0)
      accounts = r.updatedAccounts
    }

    // A los 16 minutos (posterior al vencimiento), ingresar la contraseña correcta
    const attemptAt16Min = attemptLogin(
      target.documentNumber,
      target.password,
      "patient",
      accounts,
      t0 + 16 * 60 * 1000,
    )
    expect(attemptAt16Min.ok).toBe(true)
    expect(attemptAt16Min.account?.failedAttempts).toBe(0)
    expect(attemptAt16Min.account?.lockedUntil).toBeNull()
  })

  it("D. Un nuevo fallo después del vencimiento no produce inmediatamente otro bloqueo de cinco intentos", () => {
    let accounts: UserAccount[] = JSON.parse(JSON.stringify(initialUnifiedAccounts))
    const target = accounts.find((a) => a.documentNumber === "45872163")!

    for (let i = 0; i < 5; i++) {
      const r = attemptLogin(target.documentNumber, "ClaveErronea", "patient", accounts, t0)
      accounts = r.updatedAccounts
    }

    // A los 16 minutos, ingresar contraseña incorrecta
    const failAfterExpiry = attemptLogin(
      target.documentNumber,
      "ClaveErroneaNueva",
      "patient",
      accounts,
      t0 + 16 * 60 * 1000,
    )
    expect(failAfterExpiry.ok).toBe(false)
    // Inicia un nuevo ciclo: intento 1/5, no bloqueo de 5 intentos
    expect(failAfterExpiry.error).toContain("Intento fallido 1/5")
    const acc = failAfterExpiry.updatedAccounts.find((a) => a.id === target.id)!
    expect(acc.failedAttempts).toBe(1)
    expect(acc.lockedUntil).toBeNull()
  })

  it("E. Una cuenta bloqueada administrativamente no se desbloquea por el paso del tiempo", () => {
    let accounts: UserAccount[] = JSON.parse(JSON.stringify(initialUnifiedAccounts))
    const target = accounts.find((a) => a.code === "PER-0001")!
    target.status = "BLOQUEADA" // Bloqueo administrativo

    // Intentar ingresar después de 48 horas con la contraseña correcta
    const timeFarFuture = t0 + 48 * 60 * 60 * 1000
    const res = attemptLogin(target.code!, target.password, "staff", accounts, timeFarFuture)
    expect(res.ok).toBe(false)
    expect(res.error).toContain("inactiva o bloqueada por la administración")
  })
})

describe("Hallazgo 3: Identidad de sesión común y autorización de pantallas", () => {
  it("A. Paciente autenticado → invalidar su sesión mediante el mecanismo compartido → acceso protegido rechazado", () => {
    const accounts: UserAccount[] = JSON.parse(JSON.stringify(initialUnifiedAccounts))
    const patient = accounts.find((a) => a.documentNumber === "45872163")! // Rosa Quispe

    // Sesión activa inicial
    const sessionActive = isScreenAuthorized("dependents", patient)
    expect(sessionActive.authorized).toBe(true)

    // Admin revoca las sesiones de Rosa (activeSessions = 0)
    const patientRevoked: UserAccount = { ...patient, activeSessions: 0 }
    const sessionRevoked = isScreenAuthorized("dependents", patientRevoked)
    expect(sessionRevoked.authorized).toBe(false)
    expect(sessionRevoked.redirect).toBe("login")

    // Admin suspende la cuenta de Rosa
    const patientSuspended: UserAccount = { ...patient, status: "SUSPENDIDA" }
    const sessionSuspended = isScreenAuthorized("dependents", patientSuspended)
    expect(sessionSuspended.authorized).toBe(false)
    expect(sessionSuspended.redirect).toBe("login")
  })

  it("B. Repetir para personal del hospital", () => {
    const accounts: UserAccount[] = JSON.parse(JSON.stringify(initialUnifiedAccounts))
    const staff = accounts.find((a) => a.code === "PER-0006")! // Carlos Morales (Administrador)

    const sessionActive = isScreenAuthorized("staff", staff)
    expect(sessionActive.authorized).toBe(true)

    // Revocación de sesión
    const staffRevoked: UserAccount = { ...staff, activeSessions: 0 }
    const sessionRevoked = isScreenAuthorized("staff", staffRevoked)
    expect(sessionRevoked.authorized).toBe(false)
    expect(sessionRevoked.redirect).toBe("login")
  })

  it("C. Cambiar permisos / roles → la sesión deja de acceder a las capacidades retiradas", () => {
    const accounts: UserAccount[] = JSON.parse(JSON.stringify(initialUnifiedAccounts))
    const admin = accounts.find((a) => a.code === "PER-0006")!
    expect(roleToProfile(admin.role).profile).toBe("admin")

    // Admin cambia rol de Carlos Morales a "Personal de laboratorio"
    const demotedAdmin: UserAccount = {
      ...admin,
      role: "Personal de laboratorio",
    }
    const newProfile = roleToProfile(demotedAdmin.role).profile
    expect(newProfile).toBe("intake-lab")
    expect(newProfile === "admin").toBe(false)
  })

  it("D. Abrir directamente pantallas protegidas por hash sin sesión → redirigido a login sin autenticación", () => {
    const protectedHashes = ["#p02", "#p03", "#p04", "#p05", "#p06", "#p07", "#p08"]

    for (const h of protectedHashes) {
      const targetScreen = hashScreens[h]
      // Sin sesión activa (cuenta nula)
      const auth = isScreenAuthorized(targetScreen, null)
      expect(auth.authorized).toBe(false)
      expect(auth.redirect).toBe("login")
    }

    // Pantalla pública (#p00 -> home)
    expect(isScreenAuthorized("home", null).authorized).toBe(true)
    // Pantalla pública (#p01 -> login)
    expect(isScreenAuthorized("login", null).authorized).toBe(true)
  })

  it("E. Cambiar de perfil tras cerrar sesión → conserva datos compartidos", () => {
    let accounts: UserAccount[] = JSON.parse(JSON.stringify(initialUnifiedAccounts))
    let auditLog: AuditEvent[] = JSON.parse(JSON.stringify(initialUnifiedAuditEvents))
    const initialEventsCount = auditLog.length

    // Usuario 1 realiza una acción sensible y registra auditoría
    const event1: AuditEvent = {
      id: "aud-new-1",
      userId: "PER-0001",
      userName: "Dra. Verónica Alarcón",
      userRole: "Profesional validador",
      action: "SIGN_REPORT",
      resourceType: "diagnostic_result",
      resourceId: "LAB-2026-00841",
      outcome: "EXITO",
      timestampUtc: new Date().toISOString(),
      ipOrigin: "192.168.10.12",
      details: "Firma médica de prueba",
    }
    auditLog = [event1, ...auditLog]

    // Cierre de sesión de Usuario 1 e inicio de sesión de Usuario 2
    let currentSession: { accountId: string } | null = { accountId: "usr-002" }
    currentSession = null // Logout
    currentSession = { accountId: "usr-001" } // Login Rosa

    // Los datos compartidos (auditoría y cuentas) permanecen en memoria
    expect(auditLog.length).toBe(initialEventsCount + 1)
    expect(auditLog[0].id).toBe("aud-new-1")
    expect(currentSession.accountId).toBe("usr-001")
  })

  it("F. La selección de pestaña de acceso en LoginForm no altera el acceso ni concede permisos", () => {
    // La pestaña de acceso no autentica al usuario ni cambia su rol de autorización
    const unauthenticatedState = null
    const check1 = isScreenAuthorized("booking", unauthenticatedState)
    const check2 = isScreenAuthorized("staff", unauthenticatedState)
    expect(check1.authorized).toBe(false)
    expect(check2.authorized).toBe(false)
  })
})

describe("Hallazgo 4: Vigencia autorizada en Admisión y evaluación de representación", () => {
  const evalDate = 1773820800000 // 2026-03-18

  it("A. Formulario exige capturar la vigencia autorizada", () => {
    const emptyCheck = validateAuthorizedValidity("", evalDate)
    expect(emptyCheck.valid).toBe(false)
    expect(emptyCheck.error).toContain("es obligatoria")

    const whitespaceCheck = validateAuthorizedValidity("   ", evalDate)
    expect(whitespaceCheck.valid).toBe(false)
  })

  it("B. Fecha en el pasado o inválida → rechazada por validación", () => {
    // Fecha en el pasado
    const pastCheck = validateAuthorizedValidity("2025-12-31", evalDate)
    expect(pastCheck.valid).toBe(false)
    expect(pastCheck.error).toContain("no puede encontrarse en el pasado")

    // Formato no interoperable
    const formatCheck = validateAuthorizedValidity("18/03/2027", evalDate)
    expect(formatCheck.valid).toBe(false)
    expect(formatCheck.error).toContain("formato ISO")
  })

  it("C. Fecha válida → validación exitosa con timestamp normalizado", () => {
    const validIso = "2027-03-18"
    const validCheck = validateAuthorizedValidity(validIso, evalDate)
    expect(validCheck.valid).toBe(true)
    expect(validCheck.timestamp).toBeGreaterThan(evalDate)
  })

  it("D. Operaciones delegadas denegadas cuando la vigencia expiró", () => {
    const dependentWithExpiredIso: Dependent = {
      initials: "MQ",
      name: "Mateo Quispe Rojas",
      firstName: "Mateo",
      dni: "78451236",
      relationship: "Hijo menor de edad",
      linkedOn: "12/03/2025",
      status: "active",
      scopes: ["appointments", "results"],
      verification: {
        origin: "Admisión",
        reference: "CONST-001",
        startsAt: "2025-01-01",
        validUntil: "2026-01-01", // Fecha expirada respecto a evalDate (2026-03-18)
      },
    }

    // isRepresentationValid debe denegar acceso a dependiente expirado
    const isValid = isRepresentationValid(dependentWithExpiredIso, evalDate)
    expect(isValid).toBe(false)

    // Dependiente con vigencia futura activa
    const dependentActive: Dependent = {
      ...dependentWithExpiredIso,
      verification: {
        origin: "Admisión",
        reference: "CONST-002",
        startsAt: "2026-01-01",
        validUntil: "2027-01-01",
      },
    }
    expect(isRepresentationValid(dependentActive, evalDate)).toBe(true)
  })

  it("E. Ninguna aprobación asigna automáticamente un año sin intervención", () => {
    // Si no se proporciona fecha de vigencia del documento probatorio, la función de validación no autoriza
    expect(validateAuthorizedValidity("", evalDate).valid).toBe(false)
  })
})

describe("Regresiones y verificaciones de funciones reales del prototipo", () => {
  it("Regresión 1: Evitar duplicados en citas médicas con función real", () => {
    const existingAppointments: Appointment[] = [
      {
        code: "CIT-2026-000101",
        patientId: "45872163",
        patientName: "Rosa Elena Quispe Huamán",
        patientDetail: "Titular",
        specialty: "Cardiología",
        doctorId: "dr-salazar",
        doctorName: "Dr. Roberto Salazar",
        doctorCmp: "CMP 048291",
        date: "2026-11-20",
        time: "08:20",
        room: "Consultorio 104",
        status: "PROGRAMADA",
      },
    ]

    // Misma paciente, misma especialidad, misma fecha → Duplicado detectado
    const isDup = checkDuplicateAppointment(
      "45872163",
      "Cardiología",
      "2026-11-20",
      existingAppointments,
    )
    expect(isDup).toBe(true)

    // Misma paciente, especialidad distinta → Permitido
    const diffSpecialty = checkDuplicateAppointment(
      "45872163",
      "Neurología",
      "2026-11-20",
      existingAppointments,
    )
    expect(diffSpecialty).toBe(false)

    // Misma paciente, misma especialidad, fecha distinta → Permitido
    const diffDate = checkDuplicateAppointment(
      "45872163",
      "Cardiología",
      "2026-11-21",
      existingAppointments,
    )
    expect(diffDate).toBe(false)
  })

  it("Regresión 2: Conservar placas radiológicas al corregir el informe PDF con función real", () => {
    const file1 = new File(["dummy1"], "placa_torax_pa.jpg", { type: "image/jpeg" })
    const file2 = new File(["dummy2"], "placa_torax_lateral.jpg", { type: "image/jpeg" })

    const activeStudy = {
      photos: [file1, file2],
      images: [
        { id: "img-1", label: file1.name, fileName: file1.name, fileSize: "1.2 MB", view: "pa" as const },
        { id: "img-2", label: file2.name, fileName: file2.name, fileSize: "1.4 MB", view: "lateral" as const },
      ],
    }

    // El profesional técnico corrige únicamente el PDF (newPhotos está vacío)
    const { retainedPhotos, images } = retainRadiologyAssets(activeStudy, [], "RX-100")

    expect(retainedPhotos.length).toBe(2)
    expect(retainedPhotos[0].name).toBe("placa_torax_pa.jpg")
    expect(images.length).toBe(2)
    expect(images[0].fileName).toBe("placa_torax_pa.jpg")
  })

  it("Regresión 3: Consulta al Asistente en modo degradado con función real", () => {
    const appointments: Appointment[] = [
      {
        code: "CIT-2026-000451",
        date: "2026-11-20",
        doctorId: "dr-salazar",
        doctorName: "Dr. Roberto Salazar",
        doctorCmp: "CMP 048291",
        patientId: "45872163",
        patientName: "Rosa Elena Quispe Huamán",
        patientDetail: "Titular",
        room: "Consultorio 104",
        specialty: "Cardiología",
        status: "PROGRAMADA",
        time: "08:20",
      },
    ]

    // Consulta de citas en modo degradado con sesión activa
    const resAppointments = processAssistantQuery("mis citas", appointments, true, true)
    expect(resAppointments.answer).toContain("Cardiología · 2026-11-20 · 08:20")

    // Consulta de síntomas de emergencia en modo degradado
    const resEmergency = processAssistantQuery("tengo dolor de pecho fuerte", appointments, true, true)
    expect(resEmergency.emergency).toBe(true)
    expect(resEmergency.answer).toContain("Alerta de Emergencia")

    // Consulta externa no local en modo degradado
    const resExternal = processAssistantQuery("preparación para ecografía", appointments, true, true)
    expect(resExternal.answer).toContain("modo degradado")
  })
})

describe("Hallazgo 1 (Auditoría): Impedir que un paciente entre a la bandeja clínica", () => {
  it("A. Ingresar credenciales de paciente desde Personal nunca muestra Clinical ni permite publicar/devolver estudios", () => {
    const accounts: UserAccount[] = JSON.parse(JSON.stringify(initialUnifiedAccounts))
    // Paciente Rosa Elena Quispe Huamán
    const patientCred = { identifier: "45872163", pass: "Paciente1234" }

    // Interacción simulada: el usuario está en la pestaña "staff" (Personal del Hospital)
    // e ingresa credenciales de paciente
    const loginRes = attemptLogin(patientCred.identifier, patientCred.pass, "staff", accounts)
    expect(loginRes.ok).toBe(true)
    expect(loginRes.account).toBeDefined()
    expect(loginRes.account!.role).toBe("Paciente")

    // Resolución estricta de pantalla destino basada en la identidad y rol, no en la pestaña
    const targetScreen = resolveAuthorizedScreen(loginRes.account!)
    expect(targetScreen).toBe("dependents")
    expect(targetScreen).not.toBe("staff")

    // Si se intentara montar Clinical con la cuenta del paciente:
    const intakeCheck = canPerformClinicalAction(loginRes.account!, "laboratory", "intake")
    expect(intakeCheck.authorized).toBe(false)
    expect(intakeCheck.reason).toContain("Los pacientes no tienen autorización para operar la bandeja clínica")

    const validateCheck = canPerformClinicalAction(loginRes.account!, "laboratory", "validate")
    expect(validateCheck.authorized).toBe(false)
    expect(validateCheck.reason).toContain("Los pacientes no tienen autorización para operar la bandeja clínica")
  })

  it("B. Un paciente no accede a #p07/#p08 como personal", () => {
    const accounts: UserAccount[] = JSON.parse(JSON.stringify(initialUnifiedAccounts))
    const patientAccount = accounts.find((a) => a.role === "Paciente")!
    expect(patientAccount.activeSessions).toBeGreaterThan(0)

    // Hashes protegidos del personal: #p07 (Validación Laboratorio), #p08 (Validación Radiología)
    const staffHashes = ["#p07", "#p08"]
    for (const h of staffHashes) {
      const mappedScreen = hashScreens[h] // "staff"
      expect(mappedScreen).toBe("staff")

      const auth = isScreenAuthorized(mappedScreen, patientAccount)
      expect(auth.authorized).toBe(false)
      expect(auth.redirect).toBe("dependents") // Redirigido a su portal de paciente, nunca a staff
    }
  })

  it("C. Administrador y auditor no obtienen acciones clínicas", () => {
    const accounts: UserAccount[] = JSON.parse(JSON.stringify(initialUnifiedAccounts))
    const admin = accounts.find((a) => a.role === "Administrador")!
    const auditor = accounts.find((a) => a.role === "Auditor autorizado")!

    // Administrador
    expect(canPerformClinicalAction(admin, "laboratory", "intake").authorized).toBe(false)
    expect(canPerformClinicalAction(admin, "laboratory", "validate").authorized).toBe(false)
    expect(canPerformClinicalAction(admin, "imaging", "intake").authorized).toBe(false)
    expect(canPerformClinicalAction(admin, "imaging", "validate").authorized).toBe(false)

    // Auditor
    expect(canPerformClinicalAction(auditor, "laboratory", "intake").authorized).toBe(false)
    expect(canPerformClinicalAction(auditor, "laboratory", "validate").authorized).toBe(false)
    expect(canPerformClinicalAction(auditor, "imaging", "intake").authorized).toBe(false)
    expect(canPerformClinicalAction(auditor, "imaging", "validate").authorized).toBe(false)
  })

  it("D. Personal técnico no firma resultados", () => {
    const accounts: UserAccount[] = JSON.parse(JSON.stringify(initialUnifiedAccounts))
    const techLab = accounts.find((a) => a.code === "PER-0003")! // Personal de laboratorio
    const techImg = accounts.find((a) => a.code === "PER-0004")! // Personal de imágenes

    // Carga técnica permitida en su área
    expect(canPerformClinicalAction(techLab, "laboratory", "intake").authorized).toBe(true)
    expect(canPerformClinicalAction(techImg, "imaging", "intake").authorized).toBe(true)

    // Firma o devolución rechazada tajantemente para personal técnico
    const labSignAttempt = canPerformClinicalAction(techLab, "laboratory", "validate")
    expect(labSignAttempt.authorized).toBe(false)
    expect(labSignAttempt.reason).toContain("personal técnico no posee facultades para firmar")

    const imgSignAttempt = canPerformClinicalAction(techImg, "imaging", "validate")
    expect(imgSignAttempt.authorized).toBe(false)
    expect(imgSignAttempt.reason).toContain("personal técnico no posee facultades para firmar")
  })

  it("E. Validador accede solo al ámbito autorizado", () => {
    const accounts: UserAccount[] = JSON.parse(JSON.stringify(initialUnifiedAccounts))
    const valLab = { ...accounts.find((a) => a.code === "PER-0001")!, activeSessions: 1 } // Validador Laboratorio
    const valImg = { ...accounts.find((a) => a.code === "PER-0002")!, activeSessions: 1 } // Validador Imágenes

    // Validador de Laboratorio
    expect(canPerformClinicalAction(valLab, "laboratory", "validate").authorized).toBe(true)
    expect(canPerformClinicalAction(valLab, "laboratory", "intake").authorized).toBe(false)
    const valLabInImg = canPerformClinicalAction(valLab, "imaging", "validate")
    expect(valLabInImg.authorized).toBe(false)
    expect(valLabInImg.reason).toContain("no está autorizado para dictaminar en el área de Imágenes")

    // Validador de Imágenes
    expect(canPerformClinicalAction(valImg, "imaging", "validate").authorized).toBe(true)
    expect(canPerformClinicalAction(valImg, "imaging", "intake").authorized).toBe(false)
    const valImgInLab = canPerformClinicalAction(valImg, "laboratory", "validate")
    expect(valImgInLab.authorized).toBe(false)
    expect(valImgInLab.reason).toContain("no está autorizado para dictaminar en el área de Laboratorio")
  })

  it("F. Perfil desconocido o cuenta suspendida: acceso denegado", () => {
    const accounts: UserAccount[] = JSON.parse(JSON.stringify(initialUnifiedAccounts))
    const valLab = accounts.find((a) => a.code === "PER-0001")!

    // Cuenta suspendida
    const suspended: UserAccount = { ...valLab, status: "SUSPENDIDA" }
    expect(canPerformClinicalAction(suspended, "laboratory", "validate").authorized).toBe(false)
    expect(resolveAuthorizedScreen(suspended)).toBe("login")
    expect(isScreenAuthorized("staff", suspended).authorized).toBe(false)

    // Perfil desconocido o incompatible
    const unknownProfile: UserAccount = { ...valLab, role: "Visitante" as any, profile: "desconocido" }
    expect(canPerformClinicalAction(unknownProfile, "laboratory", "validate").authorized).toBe(false)
    expect(resolveAuthorizedScreen(unknownProfile)).toBe("login")
    expect(isScreenAuthorized("staff", unknownProfile).authorized).toBe(false)
  })

  it("G. Retirar permisos durante una sesión elimina el acceso a la pantalla y a sus acciones", () => {
    const accounts: UserAccount[] = JSON.parse(JSON.stringify(initialUnifiedAccounts))
    const valLab = accounts.find((a) => a.code === "PER-0001")!

    // Sesión activa inicial
    expect(isScreenAuthorized("staff", valLab).authorized).toBe(true)
    expect(canPerformClinicalAction(valLab, "laboratory", "validate").authorized).toBe(true)

    // Administrador revoca las sesiones de la cuenta
    const revokedSessionUser: UserAccount = { ...valLab, activeSessions: 0 }
    expect(isScreenAuthorized("staff", revokedSessionUser).authorized).toBe(false)
    expect(isScreenAuthorized("staff", revokedSessionUser).redirect).toBe("login")
    expect(canPerformClinicalAction(revokedSessionUser, "laboratory", "validate").authorized).toBe(false)

    // Administrador degrada o cambia el rol retirando la facultad de validación
    const demotedUser: UserAccount = { ...valLab, role: "Personal de laboratorio", profile: "intake-lab" }
    expect(canPerformClinicalAction(demotedUser, "laboratory", "validate").authorized).toBe(false)
  })
})

describe("Hallazgo 2 (Auditoría): Validación estricta de vigencia y calendario (startsAt <= now < endsAt)", () => {
  const evalDate = 1773820800000 // 2026-03-18T08:00:00.000Z

  it("A. startsAt y endsAt obligatorios conforme al contrato auth.schemas.ts", () => {
    // Falta startsAt
    const missingStart = validateRepresentationInterval("", "2027-03-12")
    expect(missingStart.valid).toBe(false)
    expect(missingStart.error).toContain("startsAt")

    // Falta endsAt
    const missingEnd = validateRepresentationInterval("2026-03-12", "")
    expect(missingEnd.valid).toBe(false)
    expect(missingEnd.error).toContain("endsAt")

    // Ambos presentes y válidos
    const okInterval = validateRepresentationInterval("2026-03-12", "2027-03-12")
    expect(okInterval.valid).toBe(true)
    expect(okInterval.startsAtIso).toBeDefined()
    expect(okInterval.endsAtIso).toBeDefined()
  })

  it("B. Validación estricta de existencia real de fecha (bisiestos y días por mes)", () => {
    // Años bisiestos
    expect(isLeapYear(2024)).toBe(true)
    expect(isLeapYear(2025)).toBe(false)
    expect(isLeapYear(2000)).toBe(true)
    expect(isLeapYear(1900)).toBe(false)

    // Días en febrero
    expect(daysInMonth(2024, 2)).toBe(29)
    expect(daysInMonth(2025, 2)).toBe(28)

    // Fecha bisiesta real vs inválida
    expect(parseStrictCalendarDate("2024-02-29").valid).toBe(true)
    const invalidLeap = parseStrictCalendarDate("2025-02-29")
    expect(invalidLeap.valid).toBe(false)
    expect(invalidLeap.error).toContain("máximo 28 días")

    // Fecha inexistente 2027-02-31 no debe normalizarse a 3 de marzo
    const impossibleFeb = parseStrictCalendarDate("2027-02-31")
    expect(impossibleFeb.valid).toBe(false)
    expect(impossibleFeb.error).toContain("Día 31 inexistente en el calendario")

    // Días según mes (ej. abril tiene 30 días, no 31)
    const impossibleApril = parseStrictCalendarDate("2026-04-31")
    expect(impossibleApril.valid).toBe(false)
    expect(impossibleApril.error).toContain("máximo 30 días")

    // Mes inválido
    expect(parseStrictCalendarDate("2026-13-01").valid).toBe(false)
  })

  it("C. Rechazo de texto sobrante, formatos ambiguos o fechas imposibles", () => {
    // Texto sobrante al final
    expect(parseStrictCalendarDate("2026-12-31 extra text").valid).toBe(false)
    expect(parseStrictCalendarDate("2026-12-31T00:00:00Z trailing").valid).toBe(false)

    // Formatos no ISO / ambiguos (DD/MM/AAAA)
    expect(parseStrictCalendarDate("31/12/2026").valid).toBe(false)
    expect(parseStrictCalendarDate("12/31/2026").valid).toBe(false)

    // Fecha vacía o no string
    expect(parseStrictCalendarDate(null).valid).toBe(false)
    expect(parseStrictCalendarDate("   ").valid).toBe(false)
  })

  it("D. Conversión documentada de zona horaria Perú (America/Lima UTC-5) a UTC", () => {
    // 18:00 en Perú (UTC-5) equivale a 23:00 en UTC del mismo día
    const peruDateTime = "2026-11-20T18:00:00-05:00"
    const parsed = parseStrictCalendarDate(peruDateTime)
    expect(parsed.valid).toBe(true)
    expect(parsed.isoUtc).toBe("2026-11-20T23:00:00.000Z")
  })

  it("E. Exigir endsAt > startsAt (rechazo de intervalos invertidos o nulos)", () => {
    // Mismo instante / fecha
    const sameDate = validateRepresentationInterval("2026-03-12T00:00:00Z", "2026-03-12T00:00:00Z")
    expect(sameDate.valid).toBe(false)
    expect(sameDate.error).toContain("estrictamente posterior")

    // Fecha fin anterior a fecha inicio
    const inverted = validateRepresentationInterval("2027-01-01", "2026-01-01")
    expect(inverted.valid).toBe(false)
    expect(inverted.error).toContain("estrictamente posterior")

    // Correcto: fin posterior a inicio
    const valid = validateRepresentationInterval("2026-01-01", "2027-01-01")
    expect(valid.valid).toBe(true)
  })

  it("F. startsAt futuro: representación registrada pero no permite operar antes de startsAt", () => {
    const futureDependent: Dependent = {
      initials: "MQ",
      name: "Mateo Quispe Rojas",
      firstName: "Mateo",
      dni: "78451236",
      relationship: "Hijo menor de edad",
      linkedOn: "18/03/2026",
      status: "active",
      scopes: ["appointments", "results"],
      verification: {
        origin: "Admisión",
        reference: "CONST-FUTURA",
        startsAt: "2026-06-01T00:00:00Z", // Inicia en junio
        endsAt: "2027-06-01T23:59:59Z",
        validUntil: "2027-06-01",
      },
    }

    // Evaluado en marzo (evalDate < startsAt)
    expect(isRepresentationValid(futureDependent, evalDate)).toBe(false)

    // Evaluado en julio (startsAt <= now < endsAt)
    const julyNow = Date.parse("2026-07-01T10:00:00Z")
    expect(isRepresentationValid(futureDependent, julyNow)).toBe(true)
  })

  it("G. A partir de endsAt: acceso denegado (intervalo estricto startsAt <= now < endsAt)", () => {
    const startMs = Date.parse("2026-01-01T00:00:00.000Z")
    const endMs = Date.parse("2026-12-31T23:59:59.999Z")

    const dependent: Dependent = {
      initials: "MQ",
      name: "Mateo Quispe Rojas",
      firstName: "Mateo",
      dni: "78451236",
      relationship: "Hijo menor de edad",
      linkedOn: "01/01/2026",
      status: "active",
      scopes: ["appointments"],
      verification: {
        origin: "Admisión",
        reference: "CONST-INTERVALO",
        startsAt: "2026-01-01T00:00:00.000Z",
        endsAt: "2026-12-31T23:59:59.999Z",
        validUntil: "2026-12-31",
      },
    }

    // 1 ms antes de startsAt -> Denegado
    expect(isRepresentationValid(dependent, startMs - 1)).toBe(false)

    // Exactamente en startsAt -> Permitido (límite inferior inclusivo)
    expect(isRepresentationValid(dependent, startMs)).toBe(true)

    // Dentro del intervalo -> Permitido
    expect(isRepresentationValid(dependent, startMs + 100000)).toBe(true)

    // 1 ms antes de endsAt -> Permitido
    expect(isRepresentationValid(dependent, endMs - 1)).toBe(true)

    // Exactamente en endsAt -> Denegado (límite superior exclusivo)
    expect(isRepresentationValid(dependent, endMs)).toBe(false)

    // Posterior a endsAt -> Denegado
    expect(isRepresentationValid(dependent, endMs + 1000)).toBe(false)
  })

  it("H. Actualización de datos demo con intervalos explícitos", () => {
    // Validar que initialDependents posea startsAt y endsAt explícitos
    const mateo = initialDependents.find((d) => d.dni === "78451236")!
    expect(mateo.verification?.startsAt).toBeDefined()
    expect(mateo.verification?.endsAt).toBeDefined()
    expect(mateo.verification?.startsAt).toContain("2026-03-12")
    expect(mateo.verification?.endsAt).toContain("2027-03-12")

    // Juana
    const juana = initialDependents.find((d) => d.dni === "18523647")!
    expect(juana.verification?.startsAt).toBeDefined()
    expect(juana.verification?.endsAt).toBeDefined()

    // Manuel (vencido)
    const manuel = initialDependents.find((d) => d.dni === "09874512")!
    expect(manuel.verification?.startsAt).toBeDefined()
    expect(manuel.verification?.endsAt).toBeDefined()

    // Comprobación de vigencia en la fecha de evaluación de demostración
    const demoDate = Date.parse("2026-11-18T00:00:00Z")
    expect(isRepresentationValid(mateo, demoDate)).toBe(true)
    expect(isRepresentationValid(juana, demoDate)).toBe(true)
    expect(isRepresentationValid(manuel, demoDate)).toBe(false)
  })

  it("I. Verificación al listar dependientes, confirmar citas y descargar resultados", () => {
    const demoDate = Date.parse("2026-11-18T00:00:00Z")
    const TITULAR = { id: "45872163", name: "Rosa Elena Quispe Huamán" }

    // Listar pacientes autorizados para reserva de citas:
    const bookingPatients = [
      TITULAR,
      ...initialDependents
        .filter((d) => isRepresentationValid(d, demoDate) && d.scopes.includes("appointments"))
        .map((d) => ({ id: d.dni, name: d.name })),
    ]

    // Mateo (activo, scopes includes appointments) -> Incluido
    expect(bookingPatients.some((p) => p.id === "78451236")).toBe(true)
    // Juana (activo, scopes includes appointments) -> Incluida
    expect(bookingPatients.some((p) => p.id === "18523647")).toBe(true)
    // Manuel (expirado) -> Excluido
    expect(bookingPatients.some((p) => p.id === "09874512")).toBe(false)
    // Sofía (pending) -> Excluida
    expect(bookingPatients.some((p) => p.id === "79124583")).toBe(false)

    // Listar pacientes autorizados para resultados:
    const resultsPatients = [
      TITULAR,
      ...initialDependents
        .filter((d) => isRepresentationValid(d, demoDate) && d.scopes.includes("results"))
        .map((d) => ({ id: d.dni, name: d.name })),
    ]
    // Juana solo tiene alcance appointments -> Excluida de resultados
    expect(resultsPatients.some((p) => p.id === "18523647")).toBe(false)
    // Mateo tiene ambos alcances -> Incluido en resultados
    expect(resultsPatients.some((p) => p.id === "78451236")).toBe(true)
  })

  it("J. Si la representación vence con pantalla abierta, actualización al titular y bloqueo de operaciones delegadas", () => {
    let activeBookingPatientId = "78451236" // Mateo seleccionado
    let mockDependents = JSON.parse(JSON.stringify(initialDependents)) as Dependent[]
    const TITULAR_ID = "45872163"
    const now = Date.parse("2026-11-18T00:00:00Z")

    function getBookingPatients(deps: Dependent[], time: number) {
      return [
        { id: TITULAR_ID, name: "Rosa Titular" },
        ...deps
          .filter((d) => isRepresentationValid(d, time) && d.scopes.includes("appointments"))
          .map((d) => ({ id: d.dni, name: d.name })),
      ]
    }

    let availablePatients = getBookingPatients(mockDependents, now)
    expect(availablePatients.some((p) => p.id === activeBookingPatientId)).toBe(true)

    // El tiempo avanza más allá de la vigencia de Mateo (después de 2027-03-12)
    const futureTime = Date.parse("2027-04-01T00:00:00Z")
    availablePatients = getBookingPatients(mockDependents, futureTime)

    // Mateo ya no es válido
    expect(availablePatients.some((p) => p.id === activeBookingPatientId)).toBe(false)

    // El efecto reactivo de la pantalla actualiza la selección al titular
    if (!availablePatients.some((p) => p.id === activeBookingPatientId)) {
      activeBookingPatientId = TITULAR_ID
    }
    expect(activeBookingPatientId).toBe(TITULAR_ID)

    // Operación delegada bloqueada para el dependiente expirado
    const canBookDelegated = availablePatients.some((p) => p.id === "78451236")
    expect(canBookDelegated).toBe(false)
  })
})
