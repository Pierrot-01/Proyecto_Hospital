import { sampleCoverage } from "./appointments"
import { FormEvent, ReactNode, useEffect, useRef, useState } from "react"
import {
  type Appointment,
  appointmentDate,
  canCancelOnline,
  statusLabels,
} from "./appointments"
import PatientTopbar, { type PatientSection } from "./PatientTopbar"

type Tab = "upcoming" | "history"

// Texts from SDD 002 · US2, scenario 5 (boleta instructions).
const TOLERANCE_TEXT =
  "Presentarse con 15 minutos de anticipación. Se otorgará una tolerancia máxima de 10 minutos respecto a la hora programada; transcurrido este tiempo de espera, el turno se considerará AUSENTE y se procederá a atender al siguiente paciente en lista de espera o triaje."
const CANCELLATION_TEXT =
  "En caso de no poder asistir, el paciente debe cancelar la cita con al menos 24 horas de anticipación por la plataforma web para liberar el cupo solidariamente a otro ciudadano."

const weekdayShort = new Intl.DateTimeFormat("es-PE", { weekday: "short" })
const monthShort = new Intl.DateTimeFormat("es-PE", { month: "short" })
const longDate = new Intl.DateTimeFormat("es-PE", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
})

function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1)
}

function Svg({
  children,
  className = "size-[18px]",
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

const PrintIcon = () => (
  <Svg>
    <path d="M7 8V3.5h10V8M7 17H4.5v-7a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v7H17" />
    <rect x="7" y="14" width="10" height="6.5" rx="1" />
  </Svg>
)

const CancelIcon = () => (
  <Svg>
    <circle cx="12" cy="12" r="8.5" />
    <path d="m9 9 6 6M15 9l-6 6" />
  </Svg>
)

const InfoIcon = () => (
  <Svg className="size-4 shrink-0">
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 11v5M12 8h.01" />
  </Svg>
)

function StatusBadge({ status }: { status: Appointment["status"] }) {
  return (
    <span
      className={`appointment-status appointment-status--${status.toLowerCase()}`}
    >
      <span className="appointment-status__dot" />
      {statusLabels[status]}
    </span>
  )
}

type MetaProps = {
  label: string
  children: ReactNode
}

function Meta({ label, children }: MetaProps) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#64748B]">
        {label}
      </dt>
      <dd className="mt-1 truncate text-[13px] font-medium text-[#0F172A]">
        {children}
      </dd>
    </div>
  )
}

function AppointmentCard({
  appointment,
  highlighted,
  onTicket,
  onCancel,
}: {
  appointment: Appointment
  highlighted: boolean
  onTicket: () => void
  onCancel: () => void
}) {
  const date = appointmentDate(appointment)
  const upcoming = appointment.status === "PROGRAMADA"
  const cancellable = canCancelOnline(appointment)
  const ticketAvailable = upcoming || appointment.status === "ATENDIDA"

  return (
    <article
      aria-labelledby={`appointment-${appointment.code}`}
      className={`appointment-card ${
        highlighted ? "appointment-card--new" : ""
      } ${upcoming ? "" : "appointment-card--past"}`}
    >
      <div className="appointment-date">
        <span className="text-[12px] font-semibold uppercase tracking-[0.1em] text-[#088395]">
          {weekdayShort.format(date).replace(".", "")}
        </span>
        <span className="mt-0.5 text-[34px] font-semibold leading-none tracking-[-0.04em] text-[#0F172A]">
          {date.getDate()}
        </span>
        <span className="mt-1 text-[13px] font-semibold capitalize text-[#64748B]">
          {monthShort.format(date).replace(".", "")} {date.getFullYear()}
        </span>
        <span className="mt-3 rounded-lg bg-white px-2.5 py-1 font-mono text-[17px] font-semibold text-[#0A4D68] shadow-[0_1px_2px_rgb(15_23_42/8%)]">
          {appointment.time}
        </span>
      </div>

      <div className="min-w-0 py-1">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h3
              className="text-[19px] font-semibold leading-tight tracking-[-0.02em] text-[#0F172A]"
              id={`appointment-${appointment.code}`}
            >
              {appointment.patientName}
            </h3>
            <p className="mt-1 text-[13px] text-[#64748B]">
              {appointment.patientDetail} ·{" "}
              <span className="font-mono text-xs">{appointment.code}</span>
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {highlighted && <span className="new-tag">Recién reservada</span>}
            <StatusBadge status={appointment.status} />
          </div>
        </div>

        <dl className="mt-4 grid grid-cols-[0.9fr_1.25fr_1.25fr] gap-5 border-t border-[#E2E8F0] pt-4">
          <Meta label="Especialidad">{appointment.specialty}</Meta>
          <Meta label="Profesional">{appointment.doctorName}</Meta>
          <Meta label="Consultorio">{appointment.room}</Meta>
        </dl>

        {appointment.cancelReason && (
          <p className="mt-3 text-[12px] text-[#64748B]">
            Motivo: {appointment.cancelReason}
          </p>
        )}
      </div>

      <div className="flex w-[244px] shrink-0 flex-col justify-center gap-2.5 border-l border-[#E2E8F0] pl-6">
        {ticketAvailable && (
          <button
            className="card-action card-action--primary"
            onClick={onTicket}
            type="button"
          >
            <PrintIcon />
            Ver boleta / Imprimir
          </button>
        )}
        {upcoming && (
          <>
            <button
              aria-describedby={
                cancellable ? undefined : `cancel-rule-${appointment.code}`
              }
              className="card-action card-action--danger"
              disabled={!cancellable}
              onClick={onCancel}
              type="button"
            >
              <CancelIcon />
              Cancelar cita
            </button>
            {!cancellable && (
              <p
                className="flex gap-1.5 text-[11px] leading-4 text-[#64748B]"
                id={`cancel-rule-${appointment.code}`}
              >
                <InfoIcon />
                Faltan menos de 24 horas. Cancélala en la ventanilla de
                Admisión.
              </p>
            )}
          </>
        )}
        {!ticketAvailable && (
          <p className="text-[12px] leading-5 text-[#64748B]">
            Sin acciones disponibles para este estado.
          </p>
        )}
      </div>
    </article>
  )
}

function useModal(open: boolean) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])
  return ref
}

function hash(value: string) {
  let result = 2166136261
  for (const char of value) {
    result ^= char.charCodeAt(0)
    result = Math.imul(result, 16777619) >>> 0
  }
  return result
}

// Visual stand-in for the validation QR; it is not a scannable code.
function SimulatedQr({ value }: { value: string }) {
  const size = 25
  let seed = hash(value)
  const cells: Array<[number, number]> = []
  const inFinder = (x: number, y: number) =>
    (x < 8 && y < 8) || (x > size - 9 && y < 8) || (x < 8 && y > size - 9)
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      seed = Math.imul(seed ^ (seed >>> 13), 1274126177) >>> 0
      if (!inFinder(x, y) && seed % 2 === 0) cells.push([x, y])
    }
  }
  const finder = (x: number, y: number) => (
    <g key={`${x}-${y}`}>
      <rect x={x} y={y} width="7" height="7" fill="#0F172A" />
      <rect x={x + 1} y={y + 1} width="5" height="5" fill="#fff" />
      <rect x={x + 2} y={y + 2} width="3" height="3" fill="#0F172A" />
    </g>
  )
  return (
    <svg
      aria-label={`Código QR de validación simulado para ${value}`}
      className="size-[132px]"
      role="img"
      shapeRendering="crispEdges"
      viewBox={`-1 -1 ${size + 2} ${size + 2}`}
    >
      <rect x="-1" y="-1" width={size + 2} height={size + 2} fill="#fff" />
      {cells.map(([x, y]) => (
        <rect
          fill="#0F172A"
          height="1"
          key={`${x}-${y}`}
          width="1"
          x={x}
          y={y}
        />
      ))}
      {finder(0, 0)}
      {finder(size - 7, 0)}
      {finder(0, size - 7)}
    </svg>
  )
}

function TicketDialog({
  appointment,
  onClose,
}: {
  appointment: Appointment | null
  onClose: () => void
}) {
  const ref = useModal(Boolean(appointment))
  return (
    <dialog
      aria-labelledby="ticket-title"
      className="link-dialog ticket-dialog"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      ref={ref}
    >
      {appointment && (
        <div className="flex max-h-[calc(100vh-48px)] flex-col">
          <div className="boleta overflow-y-auto px-8 pb-6 pt-7">
            <header className="flex items-center gap-3.5 border-b-2 border-[#0A4D68] pb-4">
              <div className="grid size-11 place-items-center rounded-lg border border-dashed border-[#94A3B8] text-[8px] font-bold uppercase tracking-wider text-[#64748B]">
                Logo
              </div>
              <div className="flex-1">
                <p className="text-[15px] font-semibold leading-tight text-[#0F172A]">
                  Hospital Regional Docente de Las Mercedes
                </p>
                <p className="text-xs text-[#64748B]">Chiclayo</p>
              </div>
              <div className="text-right">
                <h2
                  className="text-[13px] font-bold uppercase tracking-[0.08em] text-[#0A4D68]"
                  id="ticket-title"
                >
                  Boleta de cita médica
                </h2>
                <p className="mt-0.5 font-mono text-[13px] font-semibold text-[#0F172A]">
                  {appointment.code}
                </p>
              </div>
            </header>

            <div className="mt-5 grid grid-cols-[1fr_148px] gap-6">
              <div className="space-y-4">
                <section>
                  <h3 className="ticket-heading">Datos del paciente</h3>
                  <dl className="ticket-grid">
                    <dt>Nombres</dt>
                    <dd>{appointment.patientName}</dd>
                    <dt>DNI</dt>
                    <dd className="font-mono">{appointment.patientId}</dd>
                    <dt>Aseguramiento</dt><dd>{appointment.insurance ?? sampleCoverage(appointment.patientId) ?? "Sin dato"}</dd>
                    <dt>N.° de ticket</dt>
                    <dd className="font-mono">{appointment.code}</dd>
                  </dl>
                </section>
                <section>
                  <h3 className="ticket-heading">Datos de atención</h3>
                  <dl className="ticket-grid">
                    <dt>Especialidad</dt>
                    <dd>{appointment.specialty}</dd>
                    <dt>Consultorio</dt>
                    <dd>{appointment.room}</dd>
                    <dt>Médico</dt>
                    <dd>
                      {appointment.doctorName}{" "}
                      <span className="font-mono text-xs text-[#64748B]">
                        {appointment.doctorCmp}
                      </span>
                    </dd>
                    <dt>Fecha y hora</dt>
                    <dd>
                      {capitalize(
                        longDate.format(appointmentDate(appointment)),
                      )}{" "}
                      · <span className="font-mono">{appointment.time}</span>
                    </dd>
                  </dl>
                </section>
              </div>
              <div className="flex flex-col items-center text-center">
                <SimulatedQr value={appointment.code} />
                <p className="mt-2 text-[10px] leading-3 text-[#64748B]">
                  QR de validación para triaje (simulado)
                </p>
              </div>
            </div>

            <section className="mt-5 rounded-xl border border-[#F6D3B8] bg-[#FFFAF6] p-4 text-[12px] leading-[18px] text-[#6F3A10]">
              <h3 className="font-semibold">Instrucciones de asistencia</h3>
              <p className="mt-1">{TOLERANCE_TEXT}</p>
              <p className="mt-2">{CANCELLATION_TEXT}</p>
            </section>
          </div>
          <footer className="no-print flex justify-end gap-3 border-t border-[#E2E8F0] px-8 py-5">
            <button
              className="secondary-button whitespace-nowrap"
              onClick={onClose}
              type="button"
            >
              Cerrar
            </button>
            <button
              className="primary-button button-inline flex items-center gap-2 px-6"
              onClick={() => window.print()}
              type="button"
            >
              <PrintIcon />
              Imprimir
            </button>
          </footer>
        </div>
      )}
    </dialog>
  )
}

function CancelDialog({
  appointment,
  onClose,
  onConfirm,
}: {
  appointment: Appointment | null
  onClose: () => void
  onConfirm: (reason: string) => void
}) {
  const ref = useModal(Boolean(appointment))
  const [reason, setReason] = useState("")

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onConfirm(reason.trim())
    setReason("")
  }

  return (
    <dialog
      aria-labelledby="cancel-title"
      className="link-dialog"
      onCancel={(event) => {
        event.preventDefault()
        setReason("")
        onClose()
      }}
      ref={ref}
    >
      {appointment && (
        <form className="px-8 pb-6 pt-7" onSubmit={submit}>
          <h2
            className="text-2xl font-semibold tracking-[-0.03em] text-[#0F172A]"
            id="cancel-title"
          >
            Cancelar cita
          </h2>
          <p className="mt-1.5 text-sm leading-5 text-[#64748B]">
            {appointment.patientName} · {appointment.specialty} ·{" "}
            {capitalize(longDate.format(appointmentDate(appointment)))} ·{" "}
            <span className="font-mono">{appointment.time}</span>
          </p>
          <p className="mt-4 rounded-xl bg-[#F1F5F9] p-4 text-[13px] leading-5 text-[#334155]">
            Al cancelar, el horario queda libre de inmediato para otro paciente.
            Esta acción no se puede deshacer.
          </p>
          <label className="field-label mt-5" htmlFor="cancel-reason">
            Motivo de la cancelación
          </label>
          <textarea
            className="field-control min-h-[96px] resize-none py-3"
            id="cancel-reason"
            onChange={(event) => setReason(event.target.value)}
            placeholder="Indica brevemente por qué cancelas la cita"
            required
            value={reason}
          />
          <div className="mt-6 flex justify-end gap-3">
            <button
              className="secondary-button whitespace-nowrap"
              onClick={() => {
                setReason("")
                onClose()
              }}
              type="button"
            >
              Conservar cita
            </button>
            <button className="danger-button" type="submit">
              Cancelar cita
            </button>
          </div>
        </form>
      )}
    </dialog>
  )
}

export default function Appointments({
  appointments,
  highlightCode,
  onCancelAppointment,
  onNavigate,
  onLogout,
}: {
  appointments: Appointment[]
  highlightCode?: string
  onCancelAppointment: (code: string, reason: string) => void
  onNavigate: (section: Exclude<PatientSection, "booking">) => void
  onLogout: () => void
}) {
  const [tab, setTab] = useState<Tab>("upcoming")
  const [ticket, setTicket] = useState<Appointment | null>(null)
  const [cancelling, setCancelling] = useState<Appointment | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const upcoming = appointments
    .filter((item) => item.status === "PROGRAMADA")
    .sort((a, b) => appointmentDate(a).getTime() - appointmentDate(b).getTime())
  const history = appointments
    .filter((item) => item.status !== "PROGRAMADA")
    .sort((a, b) => appointmentDate(b).getTime() - appointmentDate(a).getTime())
  const list = tab === "upcoming" ? upcoming : history

  return (
    <div className="app-shell">
      <PatientTopbar
        active="appointments"
        onLogout={onLogout}
        onNavigate={onNavigate}
      />

      <main className="mx-auto max-w-[1312px] px-16 pb-10 pt-8">
        <p className="text-sm font-semibold text-[#088395]">Consulta externa</p>
        <h1 className="mt-2 text-[32px] font-semibold leading-tight tracking-[-0.035em] text-[#0F172A]">
          Mis citas
        </h1>
        <p className="mt-2 text-[15px] text-[#64748B]">
          Citas de la titular y de sus familiares vinculados.
        </p>

        <div
          aria-label="Citas"
          className="tab-switch mt-7"
          role="tablist"
          style={{ ["--tab-index" as string]: tab === "upcoming" ? 0 : 1 }}
        >
          <span aria-hidden="true" className="tab-switch__pill" />
          {([
            ["upcoming", "Próximas citas", upcoming.length],
            ["history", "Historial asistencial", history.length],
          ] as const).map(([id, label, count]) => (
            <button
              aria-controls="appointments-panel"
              aria-selected={tab === id}
              className={`tab-switch__tab ${
                tab === id ? "tab-switch__tab--active" : ""
              }`}
              id={`tab-${id}`}
              key={id}
              onClick={() => setTab(id)}
              role="tab"
              type="button"
            >
              {label}
              <span className="tab-switch__count">{count}</span>
            </button>
          ))}
        </div>

        <div aria-live="polite">
          {notice && (
            <p className="result-notice result-notice--active" role="status">
              <span className="flex-1">{notice}</span>
              <button
                aria-label="Cerrar aviso"
                className="text-lg leading-none"
                onClick={() => setNotice(null)}
                type="button"
              >
                ×
              </button>
            </p>
          )}
        </div>

        <section
          aria-labelledby={`tab-${tab}`}
          className="mt-6 space-y-4"
          id="appointments-panel"
          role="tabpanel"
        >
          {list.map((appointment) => (
            <AppointmentCard
              appointment={appointment}
              highlighted={
                appointment.code === highlightCode && tab === "upcoming"
              }
              key={appointment.code}
              onCancel={() => setCancelling(appointment)}
              onTicket={() => setTicket(appointment)}
            />
          ))}
          {list.length === 0 && (
            <div className="empty-slots py-14">
              <p className="text-[15px] font-semibold text-[#0F172A]">
                {tab === "upcoming"
                  ? "No tienes citas programadas"
                  : "Aún no hay citas en el historial"}
              </p>
              <p className="mt-1 text-[13px] text-[#64748B]">
                {tab === "upcoming"
                  ? "Reserva una cita desde Mis representados."
                  : "Aquí verás las citas atendidas, canceladas o con ausencia."}
              </p>
            </div>
          )}
        </section>
      </main>

      <TicketDialog appointment={ticket} onClose={() => setTicket(null)} />
      <CancelDialog
        appointment={cancelling}
        onClose={() => setCancelling(null)}
        onConfirm={(reason) => {
          if (!cancelling) return
          onCancelAppointment(cancelling.code, reason)
          setNotice(
            `Cita ${cancelling.code} cancelada. El horario quedó libre y la cita pasó al historial asistencial.`,
          )
          setCancelling(null)
        }}
      />
    </div>
  )
}
