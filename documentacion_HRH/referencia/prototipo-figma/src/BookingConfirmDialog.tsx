import { ReactNode, useEffect, useRef, useState } from "react"

export type BookingSummary = {
  patientName: string
  patientInitials: string
  patientDetail: string
  requesterName?: string
  specialty: string
  doctorName: string
  doctorCmp: string
  dateLabel: string
  time: string
  room: string
}

export type ConfirmResult = {
  ok: true
  code: string
} | ConflictResult

type ConflictResult = {
  ok: false
  duplicate?: boolean
  message?: string
}

// Texts copied from the catalog, P03 → «Modal de Confirmación de Reserva».
const TOLERANCE_NOTICE =
  "Presentarse con 15 minutos de anticipación. Se otorga una tolerancia máxima de 10 minutos respecto a su horario programado; transcurrido este tiempo se marcará condición de AUSENTE y se procederá con el siguiente paciente."
const CANCELLATION_POLICY = "Cancelación libre permitida hasta 24 horas antes."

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

function SummaryRow({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <div className="grid grid-cols-[132px_1fr] gap-4 py-2.5">
      <dt className="text-[13px] text-[#64748B]">{label}</dt>
      <dd className="text-[14px] font-semibold text-[#0F172A]">{children}</dd>
    </div>
  )
}

export default function BookingConfirmDialog({
  open,
  summary,
  onBack,
  onConfirm,
  onConflict,
  onBookAnother,
  onFinish,
  onViewAppointments,
}: {
  open: boolean
  summary: BookingSummary | null
  onBack: () => void
  onConfirm: () => Promise<ConfirmResult>
  onConflict: () => void
  onBookAnother: () => void
  onFinish: () => void
  onViewAppointments: () => void
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [phase, setPhase] = useState<"review" | "confirming" | "success">(
    "review",
  )
  const [code, setCode] = useState("")
  const [confirmed, setConfirmed] = useState<BookingSummary | null>(null)
  const [duplicateNotice, setDuplicateNotice] = useState<string | null>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) {
      setPhase("review")
      setDuplicateNotice(null)
      dialog.showModal()
    }
    if (!open && dialog.open) dialog.close()
  }, [open])

  async function confirm() {
    if (phase !== "review") return
    setConfirmed(summary)
    setPhase("confirming")
    setDuplicateNotice(null)
    const result = await onConfirm()
    if (result.ok) {
      setCode(result.code)
      setPhase("success")
    } else {
      setPhase("review")
      if (result.duplicate) {
        setDuplicateNotice(result.message ?? "No se permite duplicar citas para el mismo paciente, especialidad y día.")
      } else {
        onConflict()
      }
    }
  }

  const data = phase === "review" ? summary : confirmed

  return (
    <dialog
      aria-labelledby="booking-confirm-title"
      className="link-dialog"
      onCancel={(event) => {
        event.preventDefault()
        if (phase === "review") onBack()
        if (phase === "success") onFinish()
      }}
      ref={dialogRef}
    >
      {data && phase !== "success" && (
        <div className="flex max-h-[calc(100vh-48px)] flex-col">
          <header className="border-b border-[#E2E8F0] px-8 pb-5 pt-7">
            <h2
              className="text-2xl font-semibold tracking-[-0.03em] text-[#0F172A]"
              id="booking-confirm-title"
            >
              Confirmar reserva
            </h2>
            <p className="mt-1.5 text-sm text-[#64748B]">
              Revisa los datos del cupo antes de confirmar.
            </p>
          </header>

          <div className="space-y-5 overflow-y-auto px-8 py-6">
            {duplicateNotice && (
              <section className="notice-block border-2 border-[#E76F51] bg-[#FFF5F5] text-[#B83A1B]" role="alert">
                <span className="notice-block__icon bg-[#E76F51]/20 text-[#B83A1B]">
                  <Svg className="size-4">
                    <circle cx="12" cy="12" r="8.5" />
                    <path d="m15 9-6 6M9 9l6 6" />
                  </Svg>
                </span>
                <div>
                  <h3 className="text-[13px] font-bold text-[#B83A1B]">
                    Reserva duplicada no permitida
                  </h3>
                  <p className="mt-1 text-[13px] leading-5 text-[#7F1D1D]">
                    {duplicateNotice}
                  </p>
                </div>
              </section>
            )}

            <section
              aria-label="Paciente"
              className="flex items-center gap-3.5 rounded-xl bg-[#F1F5F9] px-4 py-3.5"
            >
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[#0A4D68] text-sm font-bold text-white">
                {data.patientInitials}
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#088395]">
                  Cita para
                </p>
                <p className="text-[17px] font-semibold leading-tight text-[#0F172A]">
                  {data.patientName}
                </p>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  {data.patientDetail}
                  {data.requesterName &&
                    ` · Tramitada por ${data.requesterName}, titular de la cuenta`}
                </p>
              </div>
            </section>

            <dl className="divide-y divide-[#E2E8F0] border-y border-[#E2E8F0]">
              <SummaryRow label="Especialidad">{data.specialty}</SummaryRow>
              <SummaryRow label="Profesional">
                {data.doctorName}
                <span className="ml-2 font-mono text-xs font-medium text-[#64748B]">
                  {data.doctorCmp}
                </span>
              </SummaryRow>
              <SummaryRow label="Fecha">{data.dateLabel}</SummaryRow>
              <SummaryRow label="Hora estimada">
                <span className="font-mono">{data.time}</span>
              </SummaryRow>
              <SummaryRow label="Consultorio">{data.room}</SummaryRow>
            </dl>

            <section className="notice-block notice-block--warning">
              <span className="notice-block__icon">
                <Svg className="size-4">
                  <circle cx="12" cy="12" r="8.5" />
                  <path d="M12 7.5V12l3 2" />
                </Svg>
              </span>
              <div>
                <h3 className="text-[13px] font-semibold">
                  Aviso de asistencia
                </h3>
                <p className="mt-1 text-[13px] leading-5">{TOLERANCE_NOTICE}</p>
              </div>
            </section>

            <section className="notice-block">
              <span className="notice-block__icon">
                <Svg className="size-4">
                  <path d="M8 2.5v4M16 2.5v4M3.5 10h17" />
                  <rect x="3.5" y="4.5" width="17" height="16" rx="2.5" />
                </Svg>
              </span>
              <div>
                <h3 className="text-[13px] font-semibold">
                  Política de cancelación
                </h3>
                <p className="mt-1 text-[13px] leading-5">
                  {CANCELLATION_POLICY}
                </p>
              </div>
            </section>
          </div>

          <footer className="flex items-center justify-end gap-3 border-t border-[#E2E8F0] px-8 py-5">
            <p aria-live="polite" className="sr-only">
              {phase === "confirming" ? "Confirmando la reserva del cupo…" : ""}
            </p>
            <button
              className="secondary-button whitespace-nowrap"
              disabled={phase === "confirming"}
              onClick={onBack}
              type="button"
            >
              Volver a los horarios
            </button>
            <button
              aria-busy={phase === "confirming"}
              className="primary-button button-inline flex items-center gap-2 px-6"
              disabled={phase === "confirming"}
              onClick={confirm}
              type="button"
            >
              {phase === "confirming" && (
                <span aria-hidden="true" className="spinner" />
              )}
              {phase === "confirming" ? "Confirmando…" : "Confirmar cita"}
            </button>
          </footer>
        </div>
      )}

      {data && phase === "success" && (
        <div className="px-8 pb-7 pt-8" role="status">
          <span className="grid size-14 place-items-center rounded-full bg-[#00A896] text-white">
            <Svg className="size-7">
              <path d="m5 12.5 4.2 4.2L19 7" />
            </Svg>
          </span>
          <h2
            className="mt-5 text-2xl font-semibold tracking-[-0.03em] text-[#0F172A]"
            id="booking-confirm-title"
          >
            Cita reservada para {data.patientName}
          </h2>
          <p className="mt-1.5 text-sm text-[#64748B]">
            Código de cita{" "}
            <span className="font-mono font-semibold text-[#0F172A]">
              {code}
            </span>
          </p>

          <dl className="mt-6 divide-y divide-[#E2E8F0] border-y border-[#E2E8F0]">
            <SummaryRow label="Especialidad">{data.specialty}</SummaryRow>
            <SummaryRow label="Profesional">{data.doctorName}</SummaryRow>
            <SummaryRow label="Fecha y hora">
              {data.dateLabel} · <span className="font-mono">{data.time}</span>
            </SummaryRow>
            <SummaryRow label="Consultorio">{data.room}</SummaryRow>
          </dl>

          <p className="mt-4 text-[13px] leading-5 text-[#64748B]">
            Recuerda presentarte con 15 minutos de anticipación.
          </p>

          <div className="mt-6 flex justify-end gap-3">
            <button
              className="secondary-button whitespace-nowrap"
              onClick={onBookAnother}
              type="button"
            >
              Reservar otra cita
            </button>
            <button
              className="secondary-button whitespace-nowrap"
              onClick={onFinish}
              type="button"
            >
              Ir a Mis representados
            </button>
            <button
              className="primary-button button-inline px-6"
              onClick={onViewAppointments}
              type="button"
            >
              Ver mis citas
            </button>
          </div>
        </div>
      )}
    </dialog>
  )
}
