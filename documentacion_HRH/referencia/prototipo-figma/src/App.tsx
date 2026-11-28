import { FormEvent, useEffect, useId, useState } from "react"

import Appointments from "./AppointmentsPage"

import {
  type Appointment,
  initialAppointments,
  slotKeyFor,
} from "./appointments"

import Booking, { type BookingPatient } from "./Booking"

import Results from "./ResultsPage"

import Viewer from "./Viewer"

import Clinical, { studiesSeed, type Study } from "./Clinical"

import Schedules, { type Block } from "./Schedules"

import Assistant from "./Assistant"
import PublicHome from "./PublicHome"
import AdminAccounts from "./AdminAccounts"
import AuditLog from "./AuditLog"
import AdmissionReview from "./AdmissionReview"

import { specialties } from "./bookingData"

import "./work.css"

import Dependents, { type Dependent, initialDependents } from "./Dependents"
import {
  type UserAccount,
  type AuditEvent,
  initialUnifiedAccounts,
  initialUnifiedAuditEvents,
  roleToProfile,
} from "./mockStore"
import {
  type Screen,
  hashScreens,
  type PasswordRecoveryAuth,
  requestPasswordRecovery,
  resetPasswordWithToken,
  attemptLogin,
  isScreenAuthorized,
  resolveAuthorizedScreen,
  isRepresentationValid,
} from "./prototypeDomain"

export { isRepresentationValid }

function EyeIcon({ crossed = false }: { crossed?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      className="size-5"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
    >
      <path d="M2.5 12s3.4-6 9.5-6 9.5 6 9.5 6-3.4 6-9.5 6-9.5-6-9.5-6Z" />
      <circle cx="12" cy="12" r="2.5" />
      {crossed && <path d="m4 4 16 16" />}
    </svg>
  )
}

function ChevronIcon() {
  return (
    <svg
      aria-hidden="true"
      className="size-5"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
    >
      <path d="m7 9.5 5 5 5-5" />
    </svg>
  )
}

function ShieldIcon() {
  return (
    <svg
      aria-hidden="true"
      className="size-5"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
    >
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  )
}

function PhotoPlaceholder() {
  return (
    <div
      className="photo-placeholder"
      aria-label="Espacio reservado para fotografía oficial del hospital"
    >
      <div className="photo-placeholder__sky" />
      <svg
        aria-hidden="true"
        className="absolute bottom-0 left-0 w-full text-white/22"
        fill="none"
        viewBox="0 0 576 296"
        preserveAspectRatio="none"
      >
        <path
          d="M0 224h72v-62h58v28h58v-93h204v46h62v81h122v72H0v-72Z"
          fill="currentColor"
        />
        <path
          d="M209 97V60h160v37M236 60V31h106v29M272 31V6h34v25"
          stroke="currentColor"
          strokeWidth="3"
        />
        <path
          d="M255 128h90M255 156h90M255 184h90M255 212h90"
          stroke="#0A4D68"
          strokeOpacity=".45"
          strokeWidth="9"
        />
        <path
          d="M21 224h534M95 162v62M438 143v81"
          stroke="#fff"
          strokeOpacity=".18"
          strokeWidth="2"
        />
      </svg>
      <div className="relative z-10 flex h-full items-center justify-center">
        <div className="rounded-xl border border-dashed border-white/55 bg-[#051923]/20 px-5 py-3 text-center backdrop-blur-sm">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-white">
            Fotografía institucional
          </p>
          <p className="mt-1 text-xs text-white/70">
            Recurso oficial pendiente
          </p>
        </div>
      </div>
    </div>
  )
}

function InstitutionalPanel() {
  return (
    <aside className="institutional-panel">
      <div className="relative z-10 flex h-full flex-col">
        <header className="flex items-start gap-4">
          <div className="grid size-14 shrink-0 place-items-center rounded-xl border border-dashed border-white/50 bg-white/10 text-center text-[9px] font-bold uppercase tracking-wider text-white/75">
            Logo
          </div>
          <div className="pt-0.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/65">
              Gobierno Regional de Lambayeque
            </p>
            <h1 className="mt-1.5 max-w-[350px] text-[21px] font-semibold leading-[1.18] tracking-[-0.02em] text-white">
              Hospital Regional Docente de Las Mercedes
            </h1>
            <p className="mt-1 text-sm text-white/65">Chiclayo</p>
          </div>
        </header>

        <div className="my-auto py-8">
          <PhotoPlaceholder />

          <div
            className="mt-5 flex items-center gap-3"
            aria-label="Espacios reservados para sellos oficiales"
          >
            <div className="seal-placeholder">Sello oficial</div>
            <div className="seal-placeholder">Sello oficial</div>
            <span className="ml-1 max-w-[170px] text-[11px] leading-4 text-white/50">
              Espacios reservados para recursos institucionales validados.
            </span>
          </div>
        </div>

        <div className="border-t border-white/15 pt-5">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 text-[#9DE2DB]">
              <ShieldIcon />
            </span>
            <div>
              <p className="text-sm font-semibold text-white">
                Información médica confidencial
              </p>
              <p className="mt-1 max-w-[420px] text-xs leading-5 text-white/60">
                El acceso y tratamiento de sus datos personales se realiza
                conforme a la Ley N.° 29733, Ley de Protección de Datos
                Personales.
              </p>
            </div>
          </div>
        </div>
      </div>
    </aside>
  )
}

type AccessType = "patient" | "staff"

function LoginForm({
  accounts,
  onUpdateAccount,
  onUpdateAccounts,
  onLogin,
  onAddAuditEvent,
  noticeMessage,
}: {
  accounts: UserAccount[]
  onUpdateAccount: (account: UserAccount) => void
  onUpdateAccounts?: (accounts: UserAccount[]) => void
  onLogin: (access: AccessType, account?: UserAccount) => void
  onAddAuditEvent: (event: Omit<AuditEvent, "id" | "timestampUtc">) => void
  noticeMessage?: string
}) {
  const [accessType, setAccessType] = useState<AccessType>("patient")
  const [error, setError] = useState("")

  const [documentType, setDocumentType] = useState("DNI")
  const [showPassword, setShowPassword] = useState(false)

  // Recovery flow states
  const [recoveryOpen, setRecoveryOpen] = useState(false)
  const [recoverySent, setRecoverySent] = useState(false)
  const [recoveryResetting, setRecoveryResetting] = useState(false)
  const [simulateExpiredLink, setSimulateExpiredLink] = useState(false)
  const [recoveryEmail, setRecoveryEmail] = useState("")
  const [recoveryAuth, setRecoveryAuth] = useState<PasswordRecoveryAuth | null>(null)
  const [recoveryTokenState, setRecoveryTokenState] = useState<"vigente" | "usado" | "vencido">("vigente")
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [resetSuccess, setResetSuccess] = useState(false)
  const [resetError, setResetError] = useState("")

  const documentId = useId()
  const passwordId = useId()
  const emailId = useId()

  function handleRecoverySubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setRecoverySent(true)
    setResetSuccess(false)
    setResetError("")

    const res = requestPasswordRecovery(recoveryEmail, accounts)
    setRecoveryAuth(res.authorization)
    setRecoveryTokenState(res.authorization ? "vigente" : "vencido")
    onAddAuditEvent(res.auditEvent)
  }

  function handleResetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setResetError("")

    const authToUse: PasswordRecoveryAuth | null = recoveryAuth
      ? {
          ...recoveryAuth,
          status: simulateExpiredLink ? "vencido" : recoveryTokenState,
        }
      : null

    const res = resetPasswordWithToken(
      authToUse,
      newPassword,
      confirmPassword,
      accounts,
    )

    if (!res.ok) {
      setResetError(res.error ?? "No se pudo restablecer la contraseña.")
      return
    }

    if (res.updatedAccounts) {
      if (onUpdateAccounts) {
        onUpdateAccounts(res.updatedAccounts)
      } else {
        const mod = res.updatedAccounts.find((a) => a.id === authToUse?.accountId)
        if (mod) onUpdateAccount(mod)
      }
    }

    if (res.consumedAuth) {
      setRecoveryAuth(res.consumedAuth)
      setRecoveryTokenState("usado")
    }
    setResetSuccess(true)
    if (res.auditEvent) {
      onAddAuditEvent(res.auditEvent)
    }
  }

  function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError("")

    const data = new FormData(event.currentTarget)
    const identifier = String(data.get("identifier") ?? "").trim()
    const password = String(data.get("password") ?? "")

    const res = attemptLogin(identifier, password, accessType, accounts)

    if (res.updatedAccounts && res.updatedAccounts !== accounts) {
      if (onUpdateAccounts) {
        onUpdateAccounts(res.updatedAccounts)
      } else {
        const mod = res.updatedAccounts.find(
          (a) => a.documentNumber === identifier || a.code === identifier,
        )
        if (mod) onUpdateAccount(mod)
      }
    }

    if (res.auditEvent) {
      onAddAuditEvent(res.auditEvent)
    }

    if (!res.ok) {
      setError(res.error ?? "No se pudo iniciar sesión.")
      return
    }

    onLogin(accessType, res.account!)
  }

  if (recoveryOpen) {
    return (
      <div className="w-full max-w-[472px]">
        <button
          className="mb-8 inline-flex items-center gap-2 text-sm font-semibold text-[#088395] transition hover:text-[#0A4D68] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#088395] focus-visible:ring-offset-4"
          onClick={() => {
            setRecoveryOpen(false)
            setRecoverySent(false)
            setRecoveryResetting(false)
            setResetSuccess(false)
          }}
          type="button"
        >
          <span aria-hidden="true">←</span>
          Volver a iniciar sesión
        </button>

        <p className="text-sm font-semibold text-[#088395]">
          Recuperación de acceso institucional
        </p>
        <h2 className="mt-2 text-[30px] font-semibold leading-tight tracking-[-0.035em] text-[#0F172A]">
          {recoveryResetting ? "Restablecer contraseña" : "Recupera tu contraseña"}
        </h2>

        {!recoverySent && !recoveryResetting && (
          <>
            <p className="mt-3 text-[14px] leading-6 text-[#64748B]">
              Ingresa el correo electrónico asociado a tu cuenta. Se enviará un enlace de un solo uso
              con vigencia estricta de 15 minutos.
            </p>
            <form className="mt-6 space-y-4" onSubmit={handleRecoverySubmit}>
              <div>
                <label className="field-label" htmlFor={emailId}>
                  Correo electrónico registrado
                </label>
                <input
                  autoComplete="email"
                  className="field-control"
                  id={emailId}
                  placeholder="ejemplo@correo.com"
                  required
                  type="email"
                  value={recoveryEmail}
                  onChange={(e) => setRecoveryEmail(e.target.value)}
                />
              </div>
              <button className="primary-button" type="submit">
                Enviar enlace de recuperación
              </button>
            </form>
          </>
        )}

        {recoverySent && !recoveryResetting && (
          <div className="mt-6 space-y-4">
            <div className="p-4 rounded-xl bg-[#E6F3F5] border border-[#00A896]/30 text-[#007A6E] text-sm">
              <strong className="block mb-1">Solicitud de recuperación recibida:</strong>
              Si la cuenta y correo coinciden con nuestros registros, recibirá un enlace seguro de
              un solo uso con vigencia de 15 minutos. Por seguridad, no se confirma si el usuario existe.
            </div>

            <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 text-xs text-[#64748B] space-y-2">
              <span className="font-bold text-[#0F172A] block uppercase tracking-wider text-[11px]">
                Simulador del recorrido de prueba:
              </span>
              {recoveryAuth ? (
                <>
                  <p>
                    Autorización generada para <strong>{accounts.find((a) => a.id === recoveryAuth.accountId)?.fullName}</strong>. Vigencia estricta: 15 minutos.
                  </p>
                  <button
                    type="button"
                    onClick={() => setRecoveryResetting(true)}
                    className="text-xs px-3 py-1.5 bg-[#088395] text-white rounded font-medium hover:bg-[#0A4D68]"
                  >
                    Abrir enlace de recuperación de prueba (Demo) →
                  </button>
                </>
              ) : (
                <>
                  <p className="text-amber-800">
                    El correo ingresado no coincide con ninguna cuenta registrada. Conforme al SDD 001, no se emite ninguna autorización funcional ni se modifican cuentas.
                  </p>
                  <button
                    type="button"
                    onClick={() => setRecoveryResetting(true)}
                    className="text-xs px-3 py-1.5 bg-gray-200 text-gray-700 rounded font-medium hover:bg-gray-300"
                    title="Probar que intentar restablecer sin autorización es rechazado"
                  >
                    Probar restablecimiento sin autorización (Verificar rechazo) →
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {recoveryResetting && !resetSuccess && (
          <form className="mt-6 space-y-4" onSubmit={handleResetPassword}>
            <div className="rounded-lg border border-dashed border-[#F4A261] bg-[#FDF0E6]/50 p-3 text-xs">
              <label className="flex items-center gap-2 cursor-pointer font-medium text-[#8A4A16]">
                <input
                  type="checkbox"
                  checked={simulateExpiredLink}
                  onChange={(e) => setSimulateExpiredLink(e.target.checked)}
                />
                Simular enlace vencido o ya utilizado (Token inválido &gt;15 min)
              </label>
            </div>

            <div>
              <label className="field-label" htmlFor="new-password">
                Nueva contraseña (mínimo 12 caracteres)
              </label>
              <input
                id="new-password"
                className="field-control"
                required
                type="password"
                minLength={12}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Mínimo 12 caracteres"
              />
              <span className="text-[11px] text-[#64748B] block mt-1">
                Caracteres ingresados: {newPassword.length}/12
              </span>
            </div>

            <div>
              <label className="field-label" htmlFor="confirm-password">
                Confirmar nueva contraseña
              </label>
              <input
                id="confirm-password"
                className="field-control"
                required
                type="password"
                minLength={12}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repite la contraseña"
              />
            </div>

            {resetError && <p role="alert" className="text-xs text-red-700 font-semibold">{resetError}</p>}

            <button className="primary-button" type="submit">
              Actualizar contraseña
            </button>
          </form>
        )}

        {resetSuccess && (
          <div className="mt-6 p-4 rounded-xl bg-[#E6F3F5] border border-[#00A896]/30 text-[#007A6E] text-sm space-y-3">
            <strong className="block text-base">¡Contraseña actualizada con éxito!</strong>
            <p>
              Su nueva contraseña cumple con la política de seguridad requerida (mínimo 12 caracteres).
              Las demás sesiones activas han sido invalidadas preventivamente.
            </p>
            <button
              type="button"
              className="solid text-xs px-4 py-2"
              onClick={() => {
                setRecoveryOpen(false)
                setRecoverySent(false)
                setRecoveryResetting(false)
                setResetSuccess(false)
              }}
            >
              Iniciar sesión ahora
            </button>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="w-full max-w-[472px]">
      <div>
        <p className="text-sm font-semibold text-[#088395]">
          Portal de acceso institucional
        </p>
        <h2 className="mt-2 text-[36px] font-semibold leading-tight tracking-[-0.04em] text-[#0F172A]">
          Iniciar sesión
        </h2>
        <p className="mt-3 text-[15px] leading-6 text-[#64748B]">
          Ingresa con las credenciales entregadas por el hospital.
        </p>
      </div>

      {noticeMessage && (
        <div role="status" className="mt-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-medium">
          {noticeMessage}
        </div>
      )}

      {/* Demo Credentials Box */}
      <div className="mt-4 p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs text-[#475569] space-y-1">
        <span className="font-bold text-[#0A4D68] block uppercase tracking-wider text-[10px]">
          Credenciales de demostración para evaluación:
        </span>
        <p>
          • <strong>Paciente:</strong> DNI <span className="font-mono">45872163</span> / Clave:{" "}
          <span className="font-mono">Paciente1234</span>
        </p>
        <p>
          • <strong>Personal:</strong> Códigos <span className="font-mono">PER-0001</span> a{" "}
          <span className="font-mono">PER-0008</span> / Clave:{" "}
          <span className="font-mono">Demo12345678</span>
        </p>
      </div>

      <div
        aria-label="Tipo de acceso"
        className="mt-6 grid grid-cols-2 rounded-xl bg-[#EEF3F5] p-1"
        role="tablist"
      >
        <button
          aria-selected={accessType === "patient"}
          className={`access-tab ${
            accessType === "patient" ? "access-tab--active" : ""
          }`}
          onClick={() => {
            setAccessType("patient")
            setError("")
          }}
          role="tab"
          type="button"
        >
          Soy Paciente
        </button>
        <button
          aria-selected={accessType === "staff"}
          className={`access-tab ${
            accessType === "staff" ? "access-tab--active" : ""
          }`}
          onClick={() => {
            setAccessType("staff")
            setError("")
          }}
          role="tab"
          type="button"
        >
          Personal del Hospital
        </button>
      </div>

      <form key={accessType} className="mt-6 space-y-5" onSubmit={login}>
        {accessType === "patient" && (
          <div>
            <label className="field-label" htmlFor="document-type">
              Tipo de documento
            </label>
            <div className="relative">
              <select
                className="field-control appearance-none pr-12"
                id="document-type"
                onChange={(event) => setDocumentType(event.target.value)}
                value={documentType}
              >
                <option>DNI</option>
                <option>Carnet de Extranjería</option>
              </select>
              <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-[#64748B]">
                <ChevronIcon />
              </span>
            </div>
          </div>
        )}

        <div>
          <label className="field-label" htmlFor={documentId}>
            {accessType === "staff" ? "Código institucional de personal" : "Número de documento"}
          </label>
          <input
            autoComplete="username"
            className="field-control"
            id={documentId}
            name="identifier"
            defaultValue={accessType === "patient" ? "45872163" : "PER-0006"}
            inputMode={accessType === "patient" && documentType === "DNI" ? "numeric" : "text"}
            maxLength={accessType === "staff" ? 20 : documentType === "DNI" ? 8 : 12}
            placeholder={
              accessType === "staff"
                ? "Ej. PER-0001 (Validación) a PER-0008 (Admisión)"
                : "Ingresa tu número de documento"
            }
            required
            type="text"
          />
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label className="field-label" htmlFor={passwordId}>
              Contraseña
            </label>
            <button
              className="mb-2 text-xs font-semibold text-[#088395] transition hover:text-[#0A4D68] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#088395] focus-visible:ring-offset-2"
              onClick={() => {
                setRecoveryOpen(true)
                setRecoverySent(false)
                setRecoveryResetting(false)
                setResetSuccess(false)
              }}
              type="button"
            >
              Olvidé mi contraseña
            </button>
          </div>
          <div className="relative">
            <input
              autoComplete="current-password"
              className="field-control pr-14"
              id={passwordId}
              name="password"
              defaultValue={accessType === "patient" ? "Paciente1234" : "Demo12345678"}
              placeholder="Ingresa tu contraseña"
              required
              type={showPassword ? "text" : "password"}
            />
            <button
              aria-label={
                showPassword ? "Ocultar contraseña" : "Mostrar contraseña"
              }
              className="absolute inset-y-0 right-0 grid w-14 place-items-center text-[#64748B] transition hover:text-[#0A4D68] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#088395]"
              onClick={() => setShowPassword((visible) => !visible)}
              type="button"
            >
              <EyeIcon crossed={showPassword} />
            </button>
          </div>
        </div>

        {error && (
          <p role="alert" className="text-xs font-semibold text-red-700 bg-red-50 p-2.5 rounded-lg border border-red-200">
            {error}
          </p>
        )}

        <button className="primary-button" type="submit">
          Iniciar sesión
        </button>
      </form>
    </div>
  )
}

const TITULAR: BookingPatient = {
  id: "45872163",

  name: "Rosa Elena Quispe Huamán",

  initials: "RQ",

  detail: "Titular",
}

export default function App() {
  const [accounts, setAccounts] = useState<UserAccount[]>(initialUnifiedAccounts)
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>(initialUnifiedAuditEvents)

  const [currentSession, setCurrentSession] = useState<{ accountId: string } | null>(null)
  const currentAccount = currentSession
    ? accounts.find((a) => a.id === currentSession.accountId) ?? null
    : null

  // The public presentation opens first; protected hashes redirect to login if no session
  const [screen, setScreen] = useState<Screen>(() => {
    const initialHash = window.location.hash
    const mapped = hashScreens[initialHash] ?? "home"
    const auth = isScreenAuthorized(mapped, null)
    return auth.authorized ? mapped : "login"
  })

  const [studies, setStudies] = useState<Study[]>(studiesSeed)
  const [catalog, setCatalog] = useState(specialties)
  const [blocks, setBlocks] = useState<Block[]>([])
  const [startSpecialty, setStartSpecialty] = useState("cardiologia")
  const [logoutNotice, setLogoutNotice] = useState<string>("")

  const profile = currentAccount?.profile ?? (currentAccount ? roleToProfile(currentAccount.role).profile : "")

  function addAuditEvent(eventData: Omit<AuditEvent, "id" | "timestampUtc">) {
    const newEvent: AuditEvent = {
      ...eventData,
      id: `aud-${Date.now().toString().slice(-4)}${Math.floor(Math.random() * 1000)}`,
      timestampUtc: new Date().toISOString(),
    }
    setAuditEvents((prev) => [newEvent, ...prev])
  }

  function updateAccount(updated: UserAccount) {
    setAccounts((prev) => prev.map((a) => (a.id === updated.id ? updated : a)))
    if (currentSession && currentSession.accountId === updated.id) {
      if (updated.status !== "ACTIVA" || (updated.activeSessions ?? 0) <= 0) {
        logout("Su sesión ha sido revocada o suspendida por el administrador.")
      }
    }
  }

  function updateAccounts(nextAccounts: UserAccount[]) {
    setAccounts(nextAccounts)
    if (currentSession) {
      const match = nextAccounts.find((a) => a.id === currentSession.accountId)
      if (!match || match.status !== "ACTIVA" || (match.activeSessions ?? 0) <= 0) {
        logout("Su sesión ha sido revocada o suspendida por el administrador.")
      }
    }
  }

  useEffect(() => {
    function handleHashChange() {
      const targetHash = window.location.hash
      const mappedScreen = hashScreens[targetHash] ?? "home"
      const auth = isScreenAuthorized(mappedScreen, currentAccount)
      if (!auth.authorized) {
        setScreen(auth.redirect)
        if (targetHash !== "#p00" && targetHash !== "#p01") {
          window.history.replaceState(null, "", "#p01")
        }
      } else {
        setScreen(mappedScreen)
      }
    }

    window.addEventListener("hashchange", handleHashChange)
    return () => window.removeEventListener("hashchange", handleHashChange)
  }, [currentAccount])

  const results = studies.filter((s) => !s.rejected)

  function updateStudy(next: Study) {
    setStudies((old) =>
      old.some((s) => s.id === next.id)
        ? old.map((s) => (s.id === next.id ? next : s))
        : [...old, next],
    )
  }

  function blockSchedule(b: Block) {
    setBlocks((old) => [...old, b])

    setAppointments((old) =>
      old.map((a) =>
        a.doctorId === b.doctor &&
        a.date === b.date &&
        a.status === "PROGRAMADA"
          ? { ...a, status: "CANCELADA_HOSPITAL", cancelReason: b.reason }
          : a,
      ),
    )
  }

  const [dependents, setDependents] = useState<Dependent[]>(initialDependents)
  const [bookingPatientId, setBookingPatientId] = useState("78451236")
  const [resultsPatientId, setResultsPatientId] = useState("78451236")
  const [resultsTab, setResultsTab] = useState<"laboratory" | "imaging">(
    () => (window.location.hash === "#p06" ? "imaging" : "laboratory"),
  )
  const [viewerResultId, setViewerResultId] = useState("IMG-2026-01934")
  const [appointments, setAppointments] = useState<Appointment[]>(initialAppointments)

  // Slots lost to a simulated concurrent request during this demo session.
  const [conflictSlots, setConflictSlots] = useState<string[]>([])
  const [highlightCode, setHighlightCode] = useState<string>()

  const takenSlots = [
    ...conflictSlots,
    ...appointments
      .filter((appointment) => appointment.status === "PROGRAMADA")
      .map(slotKeyFor),
  ]

  const nextNumber =
    Math.max(
      450,
      ...appointments.map((appointment) => Number(appointment.code.slice(-6))),
    ) + 1

  const nextCode = `CIT-2026-${String(nextNumber).padStart(6, "0")}`

  function addAppointment(appointment: Appointment) {
    // SDD 002 US2 Escenario 4: Evitar duplicidad por paciente/especialidad/fecha
    const isDuplicate = appointments.some(
      (item) =>
        item.patientId === appointment.patientId &&
        item.specialty.toLowerCase() === appointment.specialty.toLowerCase() &&
        item.date === appointment.date &&
        item.status === "PROGRAMADA",
    )
    if (isDuplicate) return

    setAppointments((current) =>
      current.some((item) => item.code === appointment.code)
        ? current
        : [...current, appointment],
    )

    setHighlightCode(appointment.code)
  }

  function cancelAppointment(code: string, reason: string) {
    setAppointments((current) =>
      current.map((item) =>
        item.code === code
          ? { ...item, status: "CANCELADA_PACIENTE", cancelReason: reason }
          : item,
      ),
    )
  }

  // Only active links with the appointments scope and valid expiration can be selected for booking.
  const bookingPatients: BookingPatient[] = [
    TITULAR,
    ...dependents
      .filter(
        (dependent) =>
          isRepresentationValid(dependent) &&
          dependent.scopes.includes("appointments"),
      )
      .map((dependent) => ({
        id: dependent.dni,
        name: dependent.name,
        initials: dependent.initials,
        detail: dependent.relationship,
      })),
  ]

  // Results follow each link's scope: only active, unexpired links that authorize results.
  const resultsPatients: BookingPatient[] = [
    TITULAR,
    ...dependents
      .filter(
        (dependent) =>
          isRepresentationValid(dependent) &&
          dependent.scopes.includes("results"),
      )
      .map((dependent) => ({
        id: dependent.dni,
        name: dependent.name,
        initials: dependent.initials,
        detail: dependent.relationship,
      })),
  ]

  // Ensure active selections fall back to titular immediately if a dependent becomes invalid/revoked/expired
  useEffect(() => {
    if (!bookingPatients.some((p) => p.id === bookingPatientId)) {
      setBookingPatientId(TITULAR.id)
    }
  }, [bookingPatients, bookingPatientId])

  useEffect(() => {
    if (!resultsPatients.some((p) => p.id === resultsPatientId)) {
      setResultsPatientId(TITULAR.id)
    }
  }, [resultsPatients, resultsPatientId])

  function logout(noticeMsg?: string) {
    setStartSpecialty("cardiologia")
    setCurrentSession(null)
    setConflictSlots([])
    setHighlightCode(undefined)
    setLogoutNotice(noticeMsg ?? "")
    setScreen("login")
    window.history.replaceState(null, "", "#p01")
  }

  if (screen === "home") {
    return (
      <PublicHome
        onLogin={() => {
          window.history.replaceState(null, "", "#p01")
          setLogoutNotice("")
          setScreen("login")
          window.scrollTo(0, 0)
        }}
      />
    )
  }

  if (screen === "staff" && currentAccount)
    return (
      <>
        <nav className="staff-nav">
          <strong>Hospital Las Mercedes · Personal del hospital</strong>
          <div>
            <strong>{currentAccount.fullName}</strong>
            <div>
              {currentAccount.code ?? currentAccount.documentNumber} · {currentAccount.area ?? currentAccount.role}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() =>
                logout(
                  "Su sesión ha expirado por 15 minutos de inactividad (FR-003). Por favor, inicie sesión nuevamente.",
                )
              }
              className="text-xs text-amber-200 hover:text-white underline cursor-pointer"
              title="Control de prueba para simular expiración de sesión sin esperar 15 minutos"
            >
              ⏱️ Simular expiración (15 min)
            </button>
            <button onClick={() => logout()}>Cerrar sesión</button>
          </div>
        </nav>
        {profile === "admin" ? (
          <AdminAccounts
            accounts={accounts}
            onAccountsChange={updateAccounts}
            onAddAuditEvent={addAuditEvent}
            onRevokeSessionOfCurrentAccount={(accId) => {
              if (currentSession?.accountId === accId) {
                logout("Su sesión ha sido revocada por el administrador.")
              }
            }}
          />
        ) : profile === "auditor" ? (
          <AuditLog events={auditEvents} onAddAuditEvent={addAuditEvent} />
        ) : profile === "admission" ? (
          <AdmissionReview
            dependents={dependents}
            onDependentsChange={setDependents}
            reviewerName={currentAccount.fullName}
            reviewerCode={currentAccount.code ?? "PER-0008"}
            onAddAuditEvent={addAuditEvent}
          />
        ) : profile === "agenda" ? (
          <Schedules
            catalog={catalog}
            change={setCatalog}
            blocks={blocks}
            block={blockSchedule}
            appointments={appointments}
          />
        ) : profile === "intake-lab" ? (
          <Clinical
            key={currentAccount.code ?? currentAccount.id}
            currentUser={currentAccount}
            studies={studies}
            update={updateStudy}
            technical={true}
            category="laboratory"
            onAddAuditEvent={addAuditEvent}
          />
        ) : profile === "val-lab" ? (
          <Clinical
            key={currentAccount.code ?? currentAccount.id}
            currentUser={currentAccount}
            studies={studies}
            update={updateStudy}
            technical={false}
            category="laboratory"
            onAddAuditEvent={addAuditEvent}
          />
        ) : profile === "intake-img" ? (
          <Clinical
            key={currentAccount.code ?? currentAccount.id}
            currentUser={currentAccount}
            studies={studies}
            update={updateStudy}
            technical={true}
            category="imaging"
            onAddAuditEvent={addAuditEvent}
          />
        ) : profile === "val-img" ? (
          <Clinical
            key={currentAccount.code ?? currentAccount.id}
            currentUser={currentAccount}
            studies={studies}
            update={updateStudy}
            technical={false}
            category="imaging"
            onAddAuditEvent={addAuditEvent}
          />
        ) : (
          <div className="p-8 text-center text-red-700 bg-red-50 border border-red-200 rounded-xl m-6">
            <h2 className="text-lg font-bold text-red-800">Acceso clínico denegado</h2>
            <p className="mt-2 text-sm text-red-600">
              El perfil asignado ({profile || "sin perfil"}) no cuenta con autorización para ninguna estación clínica u operativa del hospital.
            </p>
          </div>
        )}
      </>
    )

  const assistant = (
    <Assistant
      signedIn={currentSession !== null}
      appointments={appointments}
      book={(specialty) => {
        setBookingPatientId(TITULAR.id)
        setStartSpecialty(specialty)
        setScreen("booking")
      }}
      login={() => setScreen("login")}
    />
  )

  if (screen === "results") {
    return (
      <Results
        excludedNotice={undefined}
        initialPatientId={resultsPatientId}
        initialTab={resultsTab}
        key={resultsPatientId}
        onLogout={() => logout()}
        onNavigate={(next) => {
          setResultsTab("laboratory")
          setScreen(next)
        }}
        onOpenViewer={(resultId, patientId) => {
          setViewerResultId(resultId)
          setResultsPatientId(patientId)
          setResultsTab("imaging")
          setScreen("viewer")
        }}
        patients={resultsPatients}
        results={results}
        onAddAuditEvent={addAuditEvent}
      />
    )
  }

  if (screen === "viewer") {
    const viewerResult = results.find(
      (result) => result.id === viewerResultId,
    )

    const viewerPatient = resultsPatients.find(
      (patient) => patient.id === viewerResult?.patientId,
    )

    if (viewerResult && viewerPatient) {
      return (
        <Viewer
          onBack={() => {
            setResultsPatientId(viewerPatient.id)
            setResultsTab("imaging")
            setScreen("results")
          }}
          patientName={viewerPatient.name}
          result={viewerResult}
        />
      )
    }
  }

  if (screen === "appointments") {
    return (
      <Appointments
        appointments={appointments}
        highlightCode={highlightCode}
        key="appointments"
        onCancelAppointment={cancelAppointment}
        onLogout={() => logout()}
        onNavigate={setScreen}
      />
    )
  }

  if (screen === "booking") {
    return (
      <Booking
        catalog={catalog}
        blocks={blocks}
        initialSpecialty={startSpecialty}
        initialPatientId={bookingPatientId}
        key={bookingPatientId}
        nextCode={nextCode}
        appointments={appointments}
        onBack={() => setScreen("dependents")}
        onBooked={addAppointment}
        onLogout={() => logout()}
        onNavigate={setScreen}
        onSlotTaken={(key) =>
          setConflictSlots((current) =>
            current.includes(key) ? current : [...current, key],
          )
        }
        onViewAppointments={() => setScreen("appointments")}
        patients={bookingPatients}
        takenSlots={takenSlots}
      />
    )
  }

  if (screen === "dependents") {
    return (
      <>
        {assistant}
        <Dependents
          dependents={dependents}
          onBook={(dependent) => {
            setStartSpecialty("cardiologia")
            setBookingPatientId(dependent.dni)
            setScreen("booking")
          }}
          onDependentsChange={setDependents}
          onViewResults={(dependent) => {
            setResultsPatientId(dependent.dni)
            setScreen("results")
          }}
          onLogout={() => logout()}
          onNavigate={setScreen}
          onAddAuditEvent={addAuditEvent}
        />
      </>
    )
  }

  return (
    <main className="login-shell">
      {assistant}
      <InstitutionalPanel />
      <section className="login-panel">
        <button
          className="login-back"
          onClick={() => {
            window.history.replaceState(null, "", "#p00")
            setScreen("home")
            window.scrollTo(0, 0)
          }}
        >
          ← Volver al inicio
        </button>
        <div className="flex min-h-0 flex-1 items-center justify-center px-12 py-10">
          <LoginForm
            accounts={accounts}
            onUpdateAccount={updateAccount}
            onUpdateAccounts={updateAccounts}
            onAddAuditEvent={addAuditEvent}
            noticeMessage={logoutNotice}
            onLogin={(_access, account) => {
              setLogoutNotice("")
              if (account) {
                setCurrentSession({ accountId: account.id })
                const target = resolveAuthorizedScreen(account)
                setScreen(target)
              }
            }}
          />
        </div>
        <div className="cookie-notice" role="note">
          <span className="shrink-0 text-[#088395]">
            <ShieldIcon />
          </span>
          <p>
            Este portal utiliza cookies seguras{" "}
            <span className="font-mono text-[11px] font-semibold">
              HttpOnly
            </span>{" "}
            para proteger su privacidad clínica.
          </p>
        </div>
      </section>
    </main>
  )
}
