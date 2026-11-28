import { FormEvent, ReactNode, useEffect, useRef, useState } from "react"
import PatientTopbar, { type PatientSection } from "./PatientTopbar"
import {
  type PendingReason,
  verifyRepresentation,
} from "./representationVerifier"

const GUARDIAN_DNI = "45872163"

export type Scope = "appointments" | "results"

export type DependentStatus =
  | "active"
  | "pending"
  | "rejected"
  | "revoked"
  | "expired"

export type Dependent = {
  initials: string
  name: string
  firstName: string
  dni: string
  relationship: string
  linkedOn: string
  status: DependentStatus
  // Active links store authorized scopes; pending links store requested scopes only.
  scopes: Scope[]
  verification?: {
    origin: string
    reference: string
    validUntil?: string
    startsAt?: string
    endsAt?: string
  }
  pendingReason?: PendingReason
  rejectionReason?: string
  revokedOn?: string
}

const pendingMessages: Record<PendingReason, string> = {
  "identity-only":
    "Los datos del menor coinciden, pero no se confirmó la filiación ni la facultad de representación.",
  "not-conclusive": "La verificación automática no fue concluyente.",
  unavailable:
    "El servicio de verificación no está disponible en este momento.",
  "guardianship-review":
    "Este parentesco requiere evidencia adicional que revisa Admisión.",
}

export const initialDependents: Dependent[] = [
  {
    initials: "MQ",
    name: "Mateo Quispe Rojas",
    firstName: "Mateo",
    dni: "78451236",
    relationship: "Hijo menor de edad",
    linkedOn: "12/03/2026",
    status: "active",
    scopes: ["appointments", "results"],
    verification: {
      origin: "Verificación automática simulada",
      reference: "RENIEC-F-2026-784512",
      validUntil: "2027-03-12",
      startsAt: "2026-03-12T00:00:00Z",
      endsAt: "2027-03-12T23:59:59Z",
    },
  },
  {
    initials: "JH",
    name: "Juana Huamán Torres",
    firstName: "Juana",
    dni: "18523647",
    relationship: "Adulto mayor a cargo",
    linkedOn: "05/08/2026",
    status: "active",
    scopes: ["appointments"],
    verification: {
      origin: "Verificación manual por Admisión",
      reference: "ADM-CONST-00412",
      validUntil: "2027-08-05",
      startsAt: "2026-08-05T00:00:00Z",
      endsAt: "2027-08-05T23:59:59Z",
    },
  },
  {
    initials: "SQ",
    name: "Sofía Quispe Rojas",
    firstName: "Sofía",
    dni: "79124583",
    relationship: "Hijo menor de edad",
    linkedOn: "18/11/2026",
    status: "pending",
    scopes: ["appointments", "results"],
    pendingReason: "guardianship-review",
  },
  {
    initials: "CQ",
    name: "Carlos Quispe Huamán",
    firstName: "Carlos",
    dni: "41258963",
    relationship: "Cónyuge/Familiar",
    linkedOn: "15/02/2026",
    status: "revoked",
    scopes: ["appointments"],
    revokedOn: "10/11/2026",
  },
  {
    initials: "MQ",
    name: "Manuel Quispe Díaz",
    firstName: "Manuel",
    dni: "09874512",
    relationship: "Adulto mayor a cargo",
    linkedOn: "01/01/2025",
    status: "expired",
    scopes: ["results"],
    verification: {
      origin: "Verificación manual",
      reference: "ADM-2025-018",
      validUntil: "2026-01-01",
      startsAt: "2025-01-01T00:00:00Z",
      endsAt: "2026-01-01T23:59:59Z",
    },
  },
]

const relationships = [
  "Hijo(a) menor de edad",
  "Adulto mayor a cargo",
  "Cónyuge/Familiar",
]

const scopeLabels: Record<Scope, string> = {
  appointments: "Gestionar citas médicas",
  results: "Consultar resultados de laboratorio e imágenes",
}

function Svg({
  children,
  className = "size-5",
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
    >
      {children}
    </svg>
  )
}

const CheckIcon = () => (
  <Svg className="size-4">
    <path d="m5 12.5 4.2 4.2L19 7" />
  </Svg>
)

const LockIcon = ({ className = "size-4" }: { className?: string }) => (
  <Svg className={className}>
    <rect x="5" y="10.5" width="14" height="10" rx="2" />
    <path d="M8 10.5V7.8a4 4 0 0 1 8 0v2.7" />
  </Svg>
)

const CalendarIcon = () => (
  <Svg className="size-[18px]">
    <path d="M8 2.5v4M16 2.5v4M3.5 10h17" />
    <rect x="3.5" y="4.5" width="17" height="16" rx="2.5" />
  </Svg>
)

const DocumentIcon = () => (
  <Svg className="size-[18px]">
    <path d="M6.5 2.5h7.5l4 4v15h-11.5z" />
    <path d="M14 2.5v4h4M9.5 12.5h5M9.5 16.5h5" />
  </Svg>
)

const PlusIcon = () => (
  <Svg className="size-[18px]">
    <path d="M12 5v14M5 12h14" />
  </Svg>
)

const ClockIcon = () => (
  <Svg className="size-4">
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" />
  </Svg>
)

const CloseIcon = () => (
  <Svg className="size-5">
    <path d="m6 6 12 12M18 6 6 18" />
  </Svg>
)

type DataItemProps = {
  label: string
  children: ReactNode
}

function DataItem({ label, children }: DataItemProps) {
  return (
    <div>
      <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#64748B]">
        {label}
      </dt>
      <dd className="mt-1.5 text-sm font-medium text-[#0F172A]">{children}</dd>
    </div>
  )
}

function DependentCard({
  dependent,
  onBook,
  onViewResults,
  onRevoke,
}: {
  dependent: Dependent
  onBook: (dependent: Dependent) => void
  onViewResults: (dependent: Dependent) => void
  onRevoke?: (dependent: Dependent) => void
}) {
  if (dependent.status === "pending") {
    return <PendingDependentCard dependent={dependent} />
  }
  if (dependent.status === "rejected") {
    return <RejectedDependentCard dependent={dependent} />
  }
  if (dependent.status === "revoked") {
    return <RevokedDependentCard dependent={dependent} />
  }
  if (dependent.status === "expired") {
    return <ExpiredDependentCard dependent={dependent} />
  }

  const canBookAppointments = dependent.scopes.includes("appointments")
  const canSeeResults = dependent.scopes.includes("results")

  return (
    <article
      className="dependent-card"
      aria-labelledby={`dependent-${dependent.dni}`}
    >
      <header className="flex items-start gap-4">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-[#E6F3F5] text-sm font-bold text-[#0A4D68]">
          {dependent.initials}
        </span>
        <div className="min-w-0 flex-1">
          <h3
            id={`dependent-${dependent.dni}`}
            className="text-lg font-semibold tracking-[-0.02em] text-[#0F172A]"
          >
            {dependent.name}
          </h3>
          <span className="status-badge mt-2">
            <span className="size-1.5 rounded-full bg-[#00A896]" />
            Vínculo activo
          </span>
        </div>
      </header>

      <dl className="mt-6 grid grid-cols-[0.75fr_1.4fr_1fr] gap-4 border-y border-[#E2E8F0] py-5">
        <DataItem label="DNI">
          <span className="font-mono tracking-[0.03em]">{dependent.dni}</span>
        </DataItem>
        <DataItem label="Parentesco">{dependent.relationship}</DataItem>
        <DataItem label="Vinculado el">{dependent.linkedOn}</DataItem>
      </dl>

      <section
        className="mt-5"
        aria-label={`Alcances autorizados para ${dependent.firstName}`}
      >
        <h4 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#64748B]">
          Alcances autorizados
        </h4>
        <ul className="mt-3 space-y-2">
          {(Object.keys(scopeLabels) as Scope[]).map((scope) => {
            const allowed = dependent.scopes.includes(scope)
            return (
              <li
                className={`scope-row ${allowed ? "" : "scope-row--denied"}`}
                key={scope}
              >
                <span
                  className={`scope-icon ${
                    allowed ? "scope-icon--allowed" : ""
                  }`}
                >
                  {allowed ? <CheckIcon /> : <LockIcon />}
                </span>
                <span className="flex-1">{scopeLabels[scope]}</span>
                <span
                  className={`text-xs font-semibold ${
                    allowed ? "text-[#007A6E]" : "text-[#64748B]"
                  }`}
                >
                  {allowed ? "Autorizado" : "No autorizado"}
                </span>
              </li>
            )
          })}
        </ul>
      </section>

      <div className="mt-auto flex flex-col gap-3 pt-6">
        <div className="grid grid-cols-2 gap-3">
          {canBookAppointments && (
            <button
              className="card-action card-action--primary"
              onClick={() => onBook(dependent)}
              type="button"
            >
              <CalendarIcon />
              Sacar cita para {dependent.firstName}
            </button>
          )}
          {canSeeResults && (
            <button
              className="card-action"
              onClick={() => onViewResults(dependent)}
              type="button"
            >
              <DocumentIcon />
              Ver resultados de {dependent.firstName}
            </button>
          )}
        </div>
        {onRevoke && (
          <button
            type="button"
            onClick={() => onRevoke(dependent)}
            className="text-xs text-[#E76F51] hover:text-[#B83A1B] hover:underline font-semibold text-center pt-2"
          >
            Revocar representación legal
          </button>
        )}
      </div>
    </article>
  )
}

function RevokedDependentCard({ dependent }: { dependent: Dependent }) {
  return (
    <article
      className="dependent-card border-dashed border-[#CBD5E1] bg-[#F8FAFC]"
      aria-labelledby={`dependent-${dependent.dni}`}
    >
      <header className="flex items-start gap-4">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-[#E2E8F0] text-sm font-bold text-[#64748B]">
          {dependent.initials}
        </span>
        <div className="min-w-0 flex-1">
          <h3
            id={`dependent-${dependent.dni}`}
            className="text-lg font-semibold tracking-[-0.02em] text-[#64748B]"
          >
            {dependent.name}
          </h3>
          <span className="status-badge mt-2 bg-[#64748B]/15 text-[#475569]">
            <span className="size-1.5 rounded-full bg-[#64748B]" />
            Vínculo revocado por el titular
          </span>
        </div>
      </header>

      <dl className="mt-6 grid grid-cols-[0.75fr_1.4fr_1fr] gap-4 border-y border-[#E2E8F0] py-5">
        <DataItem label="DNI">
          <span className="font-mono tracking-[0.03em] text-[#64748B]">{dependent.dni}</span>
        </DataItem>
        <DataItem label="Parentesco">{dependent.relationship}</DataItem>
        <DataItem label="Revocado el">{dependent.revokedOn ?? dependent.linkedOn}</DataItem>
      </dl>

      <div className="mt-5 rounded-lg bg-[#F1F5F9] p-3 text-xs leading-5 text-[#475569]">
        <strong className="block text-[#0F172A] mb-1">Acceso revocado de inmediato</strong>
        El titular ha dejado sin efecto la facultad delegada. Conforme al principio de mínimo
        privilegio y la Ley N° 29733, este paciente queda excluido de la reserva de citas y de la
        descarga de resultados clínicos.
      </div>
    </article>
  )
}

function ExpiredDependentCard({ dependent }: { dependent: Dependent }) {
  return (
    <article
      className="dependent-card border-[#F4A261]/40 bg-[#FFFDF9]"
      aria-labelledby={`dependent-${dependent.dni}`}
    >
      <header className="flex items-start gap-4">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-[#FEF3C7] text-sm font-bold text-[#92400E]">
          {dependent.initials}
        </span>
        <div className="min-w-0 flex-1">
          <h3
            id={`dependent-${dependent.dni}`}
            className="text-lg font-semibold tracking-[-0.02em] text-[#0F172A]"
          >
            {dependent.name}
          </h3>
          <span className="status-badge mt-2 bg-[#F4A261]/20 text-[#8A4A16]">
            <span className="size-1.5 rounded-full bg-[#F4A261]" />
            Vínculo vencido (Caducado)
          </span>
        </div>
      </header>

      <dl className="mt-6 grid grid-cols-[0.75fr_1.4fr_1fr] gap-4 border-y border-[#E2E8F0] py-5">
        <DataItem label="DNI">
          <span className="font-mono tracking-[0.03em]">{dependent.dni}</span>
        </DataItem>
        <DataItem label="Parentesco">{dependent.relationship}</DataItem>
        <DataItem label="Venció el">{dependent.verification?.validUntil ?? "31/12/2025"}</DataItem>
      </dl>

      <div className="mt-5 rounded-lg bg-[#FDF0E6] p-3 text-xs leading-5 text-[#8A4A16]">
        <strong className="block text-[#0F172A] mb-1">Vigencia expirada</strong>
        La representación automática o acreditada alcanzó su fecha de término. Para reanudar la
        gestión delegada de citas y resultados, el titular debe renovar el vínculo con evidencia
        actualizada.
      </div>
    </article>
  )
}

function RejectedDependentCard({ dependent }: { dependent: Dependent }) {
  return (
    <article
      className="dependent-card border-red-200 bg-[#FFF8F8]"
      aria-labelledby={`dependent-${dependent.dni}`}
    >
      <header className="flex items-start gap-4">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-red-100 text-sm font-bold text-red-800">
          {dependent.initials}
        </span>
        <div className="min-w-0 flex-1">
          <h3
            id={`dependent-${dependent.dni}`}
            className="text-lg font-semibold tracking-[-0.02em] text-[#0F172A]"
          >
            {dependent.name}
          </h3>
          <span className="status-badge mt-2 bg-[#E76F51]/20 text-[#B83A1B]">
            <span className="size-1.5 rounded-full bg-[#E76F51]" />
            Vínculo rechazado por Admisión
          </span>
        </div>
      </header>

      <dl className="mt-6 grid grid-cols-[0.75fr_1.4fr_1fr] gap-4 border-y border-[#E2E8F0] py-5">
        <DataItem label="DNI">
          <span className="font-mono tracking-[0.03em]">{dependent.dni}</span>
        </DataItem>
        <DataItem label="Parentesco">{dependent.relationship}</DataItem>
        <DataItem label="Solicitado el">{dependent.linkedOn}</DataItem>
      </dl>

      <div className="mt-5 rounded-lg bg-red-50 p-3 text-xs leading-5 text-red-700">
        <strong className="block text-red-900 mb-1">Motivo de no admisión</strong>
        {dependent.rejectionReason ??
          "La documentación adjunta no acreditó de manera fehaciente la filiación ni la tutela legal sobre el menor."}
      </div>
    </article>
  )
}

function PendingDependentCard({ dependent }: { dependent: Dependent }) {
  return (
    <article
      className="dependent-card"
      aria-labelledby={`dependent-${dependent.dni}`}
    >
      <header className="flex items-start gap-4">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-[#FDF0E6] text-sm font-bold text-[#8A4A16]">
          {dependent.initials}
        </span>
        <div className="min-w-0 flex-1">
          <h3
            id={`dependent-${dependent.dni}`}
            className="text-lg font-semibold tracking-[-0.02em] text-[#0F172A]"
          >
            {dependent.name}
          </h3>
          <span className="status-badge status-badge--pending mt-2">
            <span className="size-1.5 rounded-full bg-[#F4A261]" />
            Pendiente de verificación por Admisión
          </span>
        </div>
      </header>

      <dl className="mt-6 grid grid-cols-[0.75fr_1.4fr_1fr] gap-4 border-y border-[#E2E8F0] py-5">
        <DataItem label="DNI">
          <span className="font-mono tracking-[0.03em]">{dependent.dni}</span>
        </DataItem>
        <DataItem label="Parentesco">{dependent.relationship}</DataItem>
        <DataItem label="Solicitado el">{dependent.linkedOn}</DataItem>
      </dl>

      <section
        className="mt-5"
        aria-label={`Alcances solicitados para ${dependent.firstName}`}
      >
        <h4 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#64748B]">
          Alcances solicitados
        </h4>
        <ul className="mt-3 space-y-2">
          {(Object.keys(scopeLabels) as Scope[]).map((scope) => {
            const requested = dependent.scopes.includes(scope)
            return (
              <li
                className={`scope-row ${
                  requested ? "scope-row--pending" : "scope-row--denied"
                }`}
                key={scope}
              >
                <span
                  className={`scope-icon ${
                    requested ? "scope-icon--pending" : ""
                  }`}
                >
                  <ClockIcon />
                </span>
                <span className="flex-1">{scopeLabels[scope]}</span>
                <span
                  className={`text-xs font-semibold ${
                    requested ? "text-[#8A4A16]" : "text-[#64748B]"
                  }`}
                >
                  {requested ? "Solicitado" : "No solicitado"}
                </span>
              </li>
            )
          })}
        </ul>
      </section>

      <p className="mt-auto flex items-center gap-2 pt-6 text-[13px] text-[#64748B]">
        <LockIcon />
        <span>
          <span className="font-semibold text-[#334155]">
            Alcances autorizados:
          </span>{" "}
          ninguno hasta la verificación.
        </span>
      </p>
    </article>
  )
}

function todayLabel() {
  return new Intl.DateTimeFormat("es-PE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "America/Lima",
  }).format(new Date())
}

function todayIso() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" }).format(
    new Date(),
  )
}

function LinkDependentDialog({
  open,
  existingDnis,
  onClose,
  onSubmit,
}: {
  open: boolean
  existingDnis: string[]
  onClose: () => void
  onSubmit: (dependent: Dependent) => void
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [relationship, setRelationship] = useState(relationships[0])
  const [dni, setDni] = useState("")
  const [fullName, setFullName] = useState("")
  const [birthDate, setBirthDate] = useState("")
  const [scopes, setScopes] = useState<Scope[]>([])
  const [declared, setDeclared] = useState(false)
  const [scopeError, setScopeError] = useState(false)
  const [dniError, setDniError] = useState(false)
  const [verifying, setVerifying] = useState(false)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  function reset() {
    setRelationship(relationships[0])
    setDni("")
    setFullName("")
    setBirthDate("")
    setScopes([])
    setDeclared(false)
    setScopeError(false)
    setDniError(false)
  }

  function close() {
    reset()
    onClose()
  }

  function toggleScope(scope: Scope) {
    setScopeError(false)
    setScopes((current) =>
      current.includes(scope)
        ? current.filter((item) => item !== scope)
        : [...current, scope],
    )
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (verifying) return
    if (existingDnis.includes(dni)) {
      setDniError(true)
      return
    }
    if (scopes.length === 0) {
      setScopeError(true)
      return
    }
    const typedName = fullName.trim().replace(/\s+/g, " ")
    setVerifying(true)
    const result = await verifyRepresentation({
      guardianDni: GUARDIAN_DNI,
      dependentDni: dni,
      dependentName: typedName,
      birthDate,
      relationship,
    })
    setVerifying(false)
    const confirmed = result.outcome === "confirmed"
    const name = confirmed ? result.dependentName : typedName
    const words = name.split(" ")
    onSubmit({
      initials: `${words[0]?.[0] ?? ""}${words[1]?.[0] ?? ""}`.toUpperCase(),
      name,
      firstName: words[0] ?? "",
      dni,
      relationship,
      linkedOn: todayLabel(),
      // Only a confirmed verification authorizes the requested scopes; the
      // declaration or an identity match alone keeps the request pending.
      status: confirmed ? "active" : "pending",
      scopes: (Object.keys(scopeLabels) as Scope[]).filter((scope) =>
        scopes.includes(scope),
      ),
      verification: confirmed
        ? {
            origin: "Verificación automática simulada",
            reference: result.reference,
            validUntil: result.validUntil,
            startsAt: result.startsAt,
            endsAt: result.endsAt,
          }
        : undefined,
      pendingReason: confirmed ? undefined : result.reason,
    })
    reset()
  }

  return (
    <dialog
      aria-labelledby="link-dependent-title"
      className="link-dialog"
      onCancel={(event) => {
        event.preventDefault()
        if (!verifying) close()
      }}
      ref={dialogRef}
    >
      <form
        className="flex max-h-[calc(100vh-48px)] flex-col"
        onSubmit={submit}
      >
        <header className="flex items-start justify-between gap-6 border-b border-[#E2E8F0] px-8 pb-5 pt-7">
          <div>
            <h2
              id="link-dependent-title"
              className="text-2xl font-semibold tracking-[-0.03em] text-[#0F172A]"
            >
              Vincular familiar
            </h2>
            <p className="mt-1.5 text-sm leading-5 text-[#64748B]">
              Verificaremos la filiación y la facultad de representación. Si no
              pueden confirmarse, Admisión revisará la solicitud.
            </p>
          </div>
          <button
            aria-label="Cerrar"
            className="grid size-10 shrink-0 place-items-center rounded-lg text-[#64748B] transition hover:bg-[#F1F5F9] hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#088395]"
            disabled={verifying}
            onClick={close}
            type="button"
          >
            <CloseIcon />
          </button>
        </header>

        <div className="space-y-5 overflow-y-auto px-8 py-6">
          <div className="flex items-center gap-3 rounded-xl bg-[#F1F5F9] px-4 py-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#0A4D68] text-xs font-bold text-white">
              RQ
            </span>
            <p className="text-[13px] leading-5 text-[#64748B]">
              <span className="block font-semibold text-[#0F172A]">
                Solicitante: Rosa Elena Quispe Huamán
              </span>
              Identificada por su sesión · DNI{" "}
              <span className="font-mono">{GUARDIAN_DNI}</span>
            </p>
          </div>

          <div>
            <label className="field-label" htmlFor="relationship">
              Parentesco
            </label>
            <select
              autoFocus
              className="field-control field-control--compact"
              id="relationship"
              onChange={(event) => setRelationship(event.target.value)}
              value={relationship}
            >
              {relationships.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-[1fr_1.15fr] gap-4">
            <div>
              <label className="field-label" htmlFor="dependent-dni">
                DNI del dependiente
              </label>
              <input
                aria-describedby={dniError ? "dni-error" : undefined}
                aria-invalid={dniError}
                className="field-control field-control--compact"
                id="dependent-dni"
                inputMode="numeric"
                maxLength={8}
                minLength={8}
                onChange={(event) => {
                  setDniError(false)
                  setDni(event.target.value.replace(/\D/g, ""))
                }}
                pattern="\d{8}"
                placeholder="8 dígitos"
                required
                title="Ingresa los 8 dígitos del DNI"
                value={dni}
              />
              {dniError && (
                <p
                  className="mt-2 text-xs font-medium text-[#B4472E]"
                  id="dni-error"
                  role="alert"
                >
                  Este DNI ya figura en tu lista.
                </p>
              )}
            </div>
            <div>
              <label className="field-label" htmlFor="dependent-birth-date">
                Fecha de nacimiento
              </label>
              <input
                className="field-control field-control--compact"
                id="dependent-birth-date"
                max={todayIso()}
                onChange={(event) => setBirthDate(event.target.value)}
                required
                type="date"
                value={birthDate}
              />
            </div>
          </div>

          <div>
            <label className="field-label" htmlFor="dependent-name">
              Nombres completos
            </label>
            <input
              autoComplete="off"
              className="field-control field-control--compact"
              id="dependent-name"
              onChange={(event) => setFullName(event.target.value)}
              placeholder="Nombres y apellidos del dependiente"
              required
              value={fullName}
            />
          </div>

          <fieldset aria-describedby={scopeError ? "scope-error" : undefined}>
            <legend className="field-label">Alcances solicitados</legend>
            <div className="space-y-2">
              {(Object.keys(scopeLabels) as Scope[]).map((scope) => (
                <label className="choice-row" key={scope}>
                  <input
                    checked={scopes.includes(scope)}
                    className="choice-input"
                    onChange={() => toggleScope(scope)}
                    type="checkbox"
                  />
                  <span>{scopeLabels[scope]}</span>
                </label>
              ))}
            </div>
            {scopeError && (
              <p
                className="mt-2 text-xs font-medium text-[#B4472E]"
                id="scope-error"
                role="alert"
              >
                Selecciona al menos un alcance.
              </p>
            )}
          </fieldset>

          <label className="declaration-row">
            <input
              checked={declared}
              className="choice-input mt-0.5"
              onChange={(event) => setDeclared(event.target.checked)}
              required
              type="checkbox"
            />
            <span>
              <span className="block font-semibold text-[#0F172A]">
                Declaración jurada de veracidad
              </span>
              Declaro bajo juramento que los datos consignados son verdaderos y
              que ejerzo la representación legal de este familiar.
            </span>
          </label>
        </div>

        <footer className="flex items-center justify-end gap-3 border-t border-[#E2E8F0] px-8 py-5">
          <p aria-live="polite" className="sr-only">
            {verifying
              ? "Verificando filiación y facultad de representación…"
              : ""}
          </p>
          <button
            className="secondary-button"
            disabled={verifying}
            onClick={close}
            type="button"
          >
            Cancelar
          </button>
          <button
            aria-busy={verifying}
            className="primary-button flex w-auto items-center gap-2 px-6"
            disabled={verifying}
            type="submit"
          >
            {verifying && <span aria-hidden="true" className="spinner" />}
            {verifying ? "Verificando…" : "Enviar solicitud"}
          </button>
        </footer>
      </form>
    </dialog>
  )
}

export default function Dependents({
  dependents,
  onDependentsChange,
  onBook,
  onViewResults,
  onNavigate,
  onLogout,
  onAddAuditEvent,
}: {
  dependents: Dependent[]
  onDependentsChange: (dependents: Dependent[]) => void
  onBook: (dependent: Dependent) => void
  onViewResults: (dependent: Dependent) => void
  onNavigate: (section: Exclude<PatientSection, "booking">) => void
  onLogout: () => void
  onAddAuditEvent?: (event: {
    userId: string
    userName: string
    userRole: string
    action: any
    resourceType: string
    resourceId: string
    outcome: "EXITO" | "DENEGADO"
    ipOrigin: string
    details: string
  }) => void
}) {
  const [dialogOpen, setDialogOpen] = useState(false)
  const [result, setResult] = useState<Dependent | null>(null)
  const activeCount = dependents.filter(
    (dependent) => dependent.status === "active",
  ).length

  function handleRevoke(dependent: Dependent) {
    if (
      !window.confirm(
        `¿Confirmas la revocación del vínculo de representación para ${dependent.name}? El acceso a citas y resultados quedará denegado de inmediato.`,
      )
    ) {
      return
    }

    const nextDeps = dependents.map((d) =>
      d.dni === dependent.dni
        ? {
            ...d,
            status: "revoked" as const,
            revokedOn: new Date().toLocaleDateString("es-PE"),
          }
        : d,
    )
    onDependentsChange(nextDeps)

    onAddAuditEvent?.({
      userId: GUARDIAN_DNI,
      userName: "Rosa Elena Quispe Huamán",
      userRole: "Paciente",
      action: "REPRESENTATION_REVOKED",
      resourceType: "patient_representation",
      resourceId: dependent.dni,
      outcome: "EXITO",
      ipOrigin: "200.48.12.89",
      details: `Revocación del vínculo de representación para ${dependent.name} (DNI ${dependent.dni}). Acceso a citas y resultados cancelado.`,
    })
  }

  return (
    <div className="app-shell">
      <PatientTopbar
        active="dependents"
        onLogout={onLogout}
        onNavigate={onNavigate}
      />

      <main className="mx-auto grid max-w-[1312px] grid-cols-[272px_1fr] gap-7 px-16 py-10">
        <aside
          className="profile-card"
          aria-label="Perfil de la persona que inició sesión"
        >
          <span className="grid size-16 place-items-center rounded-full bg-[#0A4D68] text-lg font-bold text-white">
            RQ
          </span>
          <p className="mt-5 text-xs font-semibold uppercase tracking-[0.1em] text-[#088395]">
            Titular de la cuenta
          </p>
          <h2 className="mt-1.5 text-xl font-semibold leading-tight tracking-[-0.02em] text-[#0F172A]">
            Rosa Elena Quispe Huamán
          </h2>
          <dl className="mt-6 space-y-4 border-t border-[#E2E8F0] pt-5">
            <DataItem label="DNI">
              <span className="font-mono tracking-[0.03em]">45872163</span>
            </DataItem>
            <DataItem label="Tipo de cuenta">Paciente</DataItem>
            <DataItem label="Familiares vinculados">
              {activeCount} vínculos activos
            </DataItem>
          </dl>
          <p className="mt-auto rounded-xl bg-[#F1F5F9] p-4 text-xs leading-5 text-[#64748B]">
            Cada familiar muestra solo las acciones incluidas en los alcances
            autorizados de su vínculo.
          </p>
        </aside>

        <section aria-labelledby="dependents-title">
          <div className="flex items-end justify-between gap-6">
            <div>
              <p className="text-sm font-semibold text-[#088395]">
                Representación de pacientes
              </p>
              <h1
                id="dependents-title"
                className="mt-2 text-[32px] font-semibold leading-tight tracking-[-0.035em] text-[#0F172A]"
              >
                Mis representados
              </h1>
              <p className="mt-2 text-[15px] text-[#64748B]">
                Familiares vinculados a tu cuenta y sus permisos.
              </p>
            </div>
            <button
              aria-haspopup="dialog"
              className="primary-button flex w-auto items-center gap-2 px-5"
              onClick={() => setDialogOpen(true)}
              type="button"
            >
              <PlusIcon />
              Vincular nuevo dependiente
            </button>
          </div>

          <div aria-live="polite">
            {result && (
              <div
                className={`result-notice ${
                  result.status === "active"
                    ? "result-notice--active"
                    : "result-notice--pending"
                }`}
                role="status"
              >
                <span className="result-notice__icon">
                  {result.status === "active" ? <CheckIcon /> : <ClockIcon />}
                </span>
                <p className="flex-1">
                  {result.status === "active" ? (
                    <>
                      <strong>Vínculo con {result.name} verificado.</strong> Se
                      confirmaron la filiación y la facultad de representación;
                      los alcances solicitados ya están autorizados.
                      {result.verification && (
                        <span className="mt-1 block text-xs opacity-80">
                          {result.verification.origin} · Ref.{" "}
                          <span className="font-mono">
                            {result.verification.reference}
                          </span>{" "}
                          · Vigente hasta {result.verification.validUntil}
                        </span>
                      )}
                    </>
                  ) : (
                    <>
                      <strong>
                        Solicitud de {result.name} enviada a Admisión.
                      </strong>{" "}
                      {result.pendingReason &&
                        pendingMessages[result.pendingReason]}{" "}
                      No se concede acceso hasta que Admisión lo verifique.
                    </>
                  )}
                </p>
                <button
                  aria-label="Cerrar aviso"
                  className="grid size-8 shrink-0 place-items-center rounded-md transition hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#088395]"
                  onClick={() => setResult(null)}
                  type="button"
                >
                  <CloseIcon />
                </button>
              </div>
            )}
          </div>

          <div className="mt-6 grid grid-cols-2 gap-6">
            {dependents.map((dependent) => (
              <DependentCard
                dependent={dependent}
                key={dependent.dni}
                onBook={onBook}
                onViewResults={onViewResults}
                onRevoke={handleRevoke}
              />
            ))}
          </div>
        </section>
      </main>
      <LinkDependentDialog
        existingDnis={dependents.map((dependent) => dependent.dni)}
        onClose={() => setDialogOpen(false)}
        onSubmit={(dependent) => {
          onDependentsChange([...dependents, dependent])
          setResult(dependent)
          setDialogOpen(false)
        }}
        open={dialogOpen}
      />
    </div>
  )
}
