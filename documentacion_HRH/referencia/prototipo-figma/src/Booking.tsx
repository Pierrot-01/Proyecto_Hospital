import {
  KeyboardEvent,
  ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"

import {
  availabilityFor,
  type Category,
  dateKey,
  type DayAvailability,
  holidayName,
  type Slot,
  type Specialty,
  turnsFor,
} from "./bookingData"

import BookingConfirmDialog, {
  type BookingSummary,
  type ConfirmResult,
} from "./BookingConfirmDialog"

import { type Appointment } from "./appointments"
import { checkDuplicateAppointment } from "./prototypeDomain"

import PatientTopbar, { type PatientSection } from "./PatientTopbar"

export type BookingPatient = {
  id: string

  name: string

  initials: string

  detail: string
}

const HORIZON_DAYS = 30

const weekdays = ["Lu", "Ma", "Mi", "Ju", "Vi", "Sá", "Do"]

const categories: Array<Category | "Todas"> = [
  "Todas",

  "Clínicas",

  "Quirúrgicas",

  "Apoyo",
]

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

const specialtyIcons: Record<string, ReactNode> = {
  heart: (
    <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z" />
  ),

  child: (
    <>
      <circle cx="12" cy="6" r="3" />
      <path d="M7 21v-6l-2-3 4-2h6l4 2-2 3v6M10 21v-4h4v4" />
    </>
  ),

  stethoscope: (
    <>
      <path d="M5 3v6a5 5 0 0 0 10 0V3M5 3h2M13 3h2" />
      <path d="M10 14v2a5 5 0 0 0 10 0v-2" />
      <circle cx="20" cy="12" r="2" />
    </>
  ),

  brain: (
    <path d="M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 1V5a2 2 0 0 0-3-1ZM15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 1" />
  ),

  scalpel: (
    <path d="m3 21 9-9M12 12l7-7a2.1 2.1 0 0 1 3 3l-7 7-3-3ZM8 16l-2-2" />
  ),

  bone: (
    <path d="M17 10c.7.7 2.2.6 3-.3a2 2 0 0 0-1.6-3.3A2 2 0 0 0 15 4.9c-.9.8-1 2.3-.3 3L8 14.7c-.7-.7-2.2-.6-3 .3a2 2 0 0 0 1.6 3.3A2 2 0 0 0 10 19.9c.9-.8 1-2.3.3-3Z" />
  ),

  eye: (
    <>
      <path d="M2.5 12s3.4-6 9.5-6 9.5 6 9.5 6-3.4 6-9.5 6-9.5-6-9.5-6Z" />
      <circle cx="12" cy="12" r="2.5" />
    </>
  ),

  leaf: <path d="M5 19c8 0 14-6 14-15C10 4 5 9 5 15v4Zm0 0 7-7" />,

  chat: <path d="M4 5h16v11H9l-5 4V5ZM8 9h8M8 12h5" />,
}

const SearchIcon = () => (
  <Svg className="size-[18px]">
    <circle cx="11" cy="11" r="6.5" />
    <path d="m20 20-4-4" />
  </Svg>
)

const ChevronIcon = ({ className = "size-5" }: { className?: string }) => (
  <Svg className={className}>
    <path d="m7 9.5 5 5 5-5" />
  </Svg>
)

const BackIcon = () => (
  <Svg className="size-[18px]">
    <path d="M19 12H5M11 18l-6-6 6-6" />
  </Svg>
)

const CheckIcon = () => (
  <Svg className="size-4">
    <path d="m5 12.5 4.2 4.2L19 7" />
  </Svg>
)

const CalendarOffIcon = () => (
  <Svg className="size-6">
    <path d="M8 2.5v4M16 2.5v4M3.5 10h17" />
    <rect x="3.5" y="4.5" width="17" height="16" rx="2.5" />
    <path d="m9.5 13.5 5 5M14.5 13.5l-5 5" />
  </Svg>
)

function slotKey(date: string, slot: Slot) {
  return `${slot.doctorId}|${date}|${slot.time}`
}

function addDays(date: Date, days: number) {
  const next = new Date(date)

  next.setDate(next.getDate() + days)

  return next
}

function limaToday() {
  const [year, month, day] = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
  })

    .format(new Date())

    .split("-")

    .map(Number)

  return new Date(year, month - 1, day)
}

const longDate = new Intl.DateTimeFormat("es-PE", {
  weekday: "long",

  day: "numeric",

  month: "long",
})

const monthLabel = new Intl.DateTimeFormat("es-PE", {
  month: "long",

  year: "numeric",
})

function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1)
}

function emptyMessage(day: DayAvailability, date: Date) {
  if (day.reason === "holiday") {
    return {
      title: `Feriado: ${holidayName(date)}`,

      body: "No hay programación médica en consulta externa para esta fecha.",
    }
  }

  if (day.reason === "no-schedule") {
    return {
      title: "Sin programación médica",

      body: "Ningún profesional de esta especialidad atiende en la fecha elegida.",
    }
  }

  return {
    title: "Sin cupos disponibles",

    body: "Todos los horarios de esta fecha ya fueron reservados.",
  }
}

function PatientSelector({
  patients,

  value,

  onChange,
}: {
  patients: BookingPatient[]

  value: string

  onChange: (id: string) => void
}) {
  const selected =
    patients.find((patient) => patient.id === value) ?? patients[0]

  return (
    <div className="patient-selector">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#E6F3F5] text-sm font-bold text-[#0A4D68]">
        {selected.initials}
      </span>
      <div className="relative min-w-0 flex-1">
        <label
          className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#64748B]"
          htmlFor="booking-patient"
        >
          Paciente · {selected.detail}
        </label>
        <select
          className="w-full appearance-none bg-transparent pr-8 text-[15px] font-semibold text-[#0F172A] outline-none"
          id="booking-patient"
          onChange={(event) => onChange(event.target.value)}
          value={value}
        >
          {patients.map((patient) => (
            <option key={patient.id} value={patient.id}>
              {patient.name}
            </option>
          ))}
        </select>
        <span className="pointer-events-none absolute bottom-0 right-0 text-[#64748B]">
          <ChevronIcon />
        </span>
      </div>
    </div>
  )
}

function CalendarGrid({
  days,

  availability,

  selectedKey,

  onSelect,
}: {
  days: Date[]

  availability: Map<string, DayAvailability>

  selectedKey: string

  onSelect: (key: string) => void
}) {
  const buttons = useRef(new Map<string, HTMLButtonElement>())

  const first = days[0]

  const offset = (first.getDay() + 6) % 7

  const cells: Array<Date | null> = [...Array(offset).fill(null), ...days]

  while (cells.length % 7) cells.push(null)

  const rows = Array.from({ length: cells.length / 7 }, (_, index) =>
    cells.slice(index * 7, index * 7 + 7),
  )

  const last = days[days.length - 1]

  const title =
    first.getMonth() === last.getMonth()
      ? capitalize(monthLabel.format(first))
      : `${capitalize(monthLabel.format(first).split(" de ")[0])} – ${monthLabel.format(last).replace(" de ", " ")}`

  function move(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const deltas: Record<string, number> = {
      ArrowLeft: -1,

      ArrowRight: 1,

      ArrowUp: -7,

      ArrowDown: 7,
    }

    let target: number | undefined =
      deltas[event.key] !== undefined ? index + deltas[event.key] : undefined

    if (event.key === "Home") target = 0

    if (event.key === "End") target = days.length - 1

    if (target === undefined) return

    event.preventDefault()

    const next = days[Math.min(Math.max(target, 0), days.length - 1)]

    onSelect(dateKey(next))

    buttons.current.get(dateKey(next))?.focus()
  }

  return (
    <div>
      <p className="text-sm font-semibold text-[#0F172A]">{title}</p>
      <p className="mt-0.5 text-xs text-[#64748B]">
        Próximos {HORIZON_DAYS} días
      </p>
      <table
        aria-label="Fechas disponibles"
        className="mt-4 w-full border-separate border-spacing-1"
        role="grid"
      >
        <thead>
          <tr>
            {weekdays.map((day) => (
              <th
                className="pb-1 text-[11px] font-semibold text-[#64748B]"
                key={day}
                scope="col"
              >
                {day}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIndex) => (
            <tr key={rowIndex}>
              {row.map((date, cellIndex) => {
                if (!date) return <td key={cellIndex} />

                const key = dateKey(date)

                const index = days.findIndex((day) => dateKey(day) === key)

                const count = availability.get(key)?.slots.length ?? 0

                const selected = key === selectedKey

                return (
                  <td key={key} role="gridcell">
                    <button
                      aria-label={`${capitalize(longDate.format(date))}: ${
                        count ? `${count} cupos disponibles` : "sin cupos"
                      }`}
                      aria-selected={selected}
                      className={`calendar-day ${
                        selected ? "calendar-day--selected" : ""
                      } ${count ? "" : "calendar-day--empty"}`}
                      onClick={() => onSelect(key)}
                      onKeyDown={(event) => move(event, index)}
                      ref={(element) => {
                        if (element) buttons.current.set(key, element)
                      }}
                      tabIndex={selected ? 0 : -1}
                      type="button"
                    >
                      {date.getDate()}
                      <span aria-hidden="true" className="calendar-day__dot" />
                    </button>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-3 flex items-center gap-4 text-[11px] text-[#64748B]">
        <span className="flex items-center gap-1.5">
          <span className="size-1.5 rounded-full bg-[#00A896]" />
          Con cupos
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-1.5 rounded-full bg-[#CBD5E1]" />
          Sin cupos
        </span>
      </div>
    </div>
  )
}

export default function Booking({
  patients,

  initialPatientId,
  catalog: specialties,
  blocks,
  initialSpecialty,

  takenSlots,

  nextCode,

  onSlotTaken,

  onBooked,

  onViewAppointments,

  onBack,

  onNavigate,

  appointments,

  onLogout,
}: {
  patients: BookingPatient[]

  catalog: Specialty[]

  blocks: { doctor: string; date: string }[]

  initialSpecialty: string

  initialPatientId: string

  takenSlots: string[]

  nextCode: string

  appointments?: Appointment[]

  onSlotTaken: (key: string) => void

  onBooked: (appointment: Appointment) => void

  onViewAppointments: () => void

  onBack: () => void

  onNavigate: (section: Exclude<PatientSection, "booking">) => void

  onLogout: () => void
}) {
  const [patientId, setPatientId] = useState(initialPatientId)

  useEffect(() => {
    if (!patients.some((p) => p.id === patientId)) {
      setPatientId(patients[0]?.id ?? "")
    }
  }, [patients, patientId])

  const [category, setCategory] = useState<Category | "Todas">("Todas")

  const [query, setQuery] = useState("")

  const [specialtyId, setSpecialtyId] = useState(initialSpecialty)

  const [doctorId, setDoctorId] = useState("all")

  const [selectedSlot, setSelectedSlot] = useState<Slot | null>(null)

  const [reviewOpen, setReviewOpen] = useState(false)

  const [conflictTime, setConflictTime] = useState<string | null>(null)

  const specialty =
    specialties.find((item) => item.id === specialtyId) ?? specialties[0]

  const doctors =
    doctorId === "all"
      ? specialty.doctors
      : specialty.doctors.filter((doctor) => doctor.id === doctorId)

  const patient = patients.find((item) => item.id === patientId) ?? patients[0]

  const days = useMemo(() => {
    const tomorrow = addDays(limaToday(), 1)

    return Array.from({ length: HORIZON_DAYS }, (_, index) =>
      addDays(tomorrow, index),
    )
  }, [])

  // Sample data: the second programmed date of the horizon is fully booked, so the

  // empty variant is always reachable near the start of the calendar.

  const availability = useMemo(() => {
    const programmed = days.filter(
      (day) =>
        !holidayName(day) &&
        doctors.some((doctor) => turnsFor(doctor, day.getDay()).length),
    )

    const fullyBookedKey = programmed[1] ? dateKey(programmed[1]) : ""

    return new Map(
      days.map((day) => {
        const key = dateKey(day)

        const raw = availabilityFor(doctors, day, fullyBookedKey)

        // Slots reserved during this session are no longer DISPONIBLE.

        const slots = raw.slots.filter(
          (slot) =>
            !blocks.some((b) => b.doctor === slot.doctorId && b.date === key) &&
            !takenSlots.includes(slotKey(key, slot)),
        )

        return [
          key,

          {
            slots,

            reason:
              raw.reason ?? (slots.length === 0 ? "fully-booked" : undefined),
          },
        ]
      }),
    )
  }, [days, doctors, takenSlots, blocks])

  const firstAvailable = days.find(
    (day) => availability.get(dateKey(day))?.slots.length,
  )

  const [dateKeySelected, setDateKeySelected] = useState(() =>
    firstAvailable ? dateKey(firstAvailable) : dateKey(days[0]),
  )

  useEffect(() => {
    setSelectedSlot(null)

    setConflictTime(null)
  }, [specialtyId, doctorId, dateKeySelected, patientId])

  const selectedDate =
    days.find((day) => dateKey(day) === dateKeySelected) ?? days[0]

  const day = availability.get(dateKeySelected) ?? { slots: [] }

  const morning = day.slots.filter((slot) => slot.time < "13:00")

  const afternoon = day.slots.filter((slot) => slot.time >= "14:00")

  const visibleSpecialties = specialties.filter(
    (item) =>
      (category === "Todas" || item.category === category) &&
      item.name

        .normalize("NFD")

        .replace(/[\u0300-\u036f]/g, "")

        .toLowerCase()

        .includes(
          query

            .normalize("NFD")

            .replace(/[\u0300-\u036f]/g, "")

            .toLowerCase()

            .trim(),
        ),
  )

  function chooseSpecialty(id: string) {
    setSpecialtyId(id)

    setDoctorId("all")

    const next = specialties.find((item) => item.id === id)

    if (!next) return

    const nextFirst = days.find(
      (candidate) =>
        !holidayName(candidate) &&
        next.doctors.some((doctor) => doctor.schedule[candidate.getDay()]),
    )

    if (nextFirst) setDateKeySelected(dateKey(nextFirst))
  }

  function doctorFor(slot: Slot) {
    return specialty.doctors.find((doctor) => doctor.id === slot.doctorId)
  }

  function slotGroup(label: string, range: string, slots: Slot[]) {
    if (slots.length === 0) return null

    return (
      <div>
        <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#64748B]">
          {label}{" "}
          <span className="font-medium normal-case tracking-normal">
            · {range}
          </span>
        </p>
        <div
          className="grid grid-cols-3 gap-2"
          role="listbox"
          aria-label={`Horarios de la ${label.toLowerCase()}`}
        >
          {slots.map((slot) => {
            const selected =
              selectedSlot?.time === slot.time &&
              selectedSlot.doctorId === slot.doctorId

            const doctor = doctorFor(slot)

            return (
              <button
                aria-selected={selected}
                className={`slot-button ${
                  selected ? "slot-button--selected" : ""
                }`}
                key={`${slot.doctorId}-${slot.time}`}
                onClick={() => {
                  setSelectedSlot(slot)

                  setConflictTime(null)
                }}
                role="option"
                type="button"
              >
                <span className="font-mono text-[14px] font-semibold">
                  {slot.time}
                </span>
                <span className="slot-button__room">
                  {slot.room.split(" · ")[0].replace("Consultorio", "Cons.")}
                  {doctorId === "all" && specialty.doctors.length > 1 && doctor
                    ? ` · ${doctor.name.split(" ").slice(0, 2).join(" ")}`
                    : ""}
                </span>
              </button>
            )
          })}
        </div>
      </div>
    )
  }

  const empty = emptyMessage(day, selectedDate)

  const nextAvailable = days.find(
    (candidate) =>
      candidate > selectedDate &&
      availability.get(dateKey(candidate))?.slots.length,
  )

  const selectedDoctor = selectedSlot ? doctorFor(selectedSlot) : undefined

  const isRepresentative = patient.detail !== "Titular"

  const summary: BookingSummary | null =
    selectedSlot && selectedDoctor
      ? {
          patientName: patient.name,

          patientInitials: patient.initials,

          patientDetail: patient.detail,

          requesterName: isRepresentative
            ? "Rosa Elena Quispe Huamán"
            : undefined,

          specialty: specialty.name,

          doctorName: selectedDoctor.name,

          doctorCmp: selectedDoctor.cmp,

          dateLabel: capitalize(longDate.format(selectedDate)),

          time: selectedSlot.time,

          room: selectedSlot.room,
        }
      : null

  // Simulates SDD 002 · US2: the first slot of each date in the specialty is

  // taken by a concurrent request (409); any other slot is reserved (201).

  async function confirmBooking(): Promise<ConfirmResult> {
    if (!selectedSlot || !selectedDoctor) return { ok: false }

    const slot = selectedSlot

    const doctor = selectedDoctor

    const date = dateKeySelected

    if (patient.id !== "45872163" && !patients.some((p) => p.id === patient.id)) {
      return {
        ok: false,
        message: "La facultad de representación para este dependiente no se encuentra vigente o ha caducado. Operación cancelada.",
      }
    }

    // SDD 002 US2 Escenario 4: Comprobar duplicidad asistencial
    const isDuplicate = checkDuplicateAppointment(
      patient.id,
      specialty.name,
      date,
      appointments ?? [],
    )

    if (isDuplicate) {
      return {
        ok: false,
        duplicate: true,
        message: `El paciente ${patient.name} ya cuenta con una cita médica activa en ${specialty.name} para la fecha ${date}. Conforme al SDD 002 (US2, escenario 4), no se permite duplicar citas para el mismo paciente, especialidad y día.`,
      }
    }

    const key = slotKey(date, slot)

    await new Promise((resolve) => setTimeout(resolve, 800))

    const contested = availabilityFor(specialty.doctors, selectedDate, "")
      .slots[0]

    if (contested && slotKey(date, contested) === key) {
      onSlotTaken(key)

      return { ok: false }
    }

    onBooked({
      code: nextCode,

      patientId: patient.id,

      patientName: patient.name,

      patientDetail: patient.detail,

      requesterName: isRepresentative ? "Rosa Elena Quispe Huamán" : undefined,

      specialty: specialty.name,

      doctorId: doctor.id,

      doctorName: doctor.name,

      doctorCmp: doctor.cmp,

      room: slot.room,

      date,

      time: slot.time,

      status: "PROGRAMADA",
    })

    return { ok: true, code: nextCode }
  }

  function handleConflict() {
    setConflictTime(selectedSlot?.time ?? null)

    setSelectedSlot(null)

    setReviewOpen(false)
  }

  return (
    <div className="app-shell">
      <PatientTopbar
        active="booking"
        onLogout={onLogout}
        onNavigate={onNavigate}
      />

      <main className="mx-auto max-w-[1312px] px-16 pb-6 pt-6">
        <div className="flex items-end justify-between gap-6">
          <div>
            <button
              className="mb-2 inline-flex items-center gap-1.5 text-sm font-semibold text-[#088395] transition hover:text-[#0A4D68] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#088395] focus-visible:ring-offset-2"
              onClick={onBack}
              type="button"
            >
              <BackIcon />
              Mis representados
            </button>
            <h1 className="text-[30px] font-semibold leading-tight tracking-[-0.035em] text-[#0F172A]">
              Reservar cita
            </h1>
            <p className="mt-1 text-[15px] text-[#64748B]">
              Elige especialidad, profesional y fecha para ver los horarios
              disponibles.
            </p>
          </div>
          <PatientSelector
            onChange={setPatientId}
            patients={patients}
            value={patientId}
          />
        </div>

        <div className="mt-6 grid grid-cols-[392px_minmax(0,1fr)] gap-6">
          <section
            aria-labelledby="specialties-title"
            className="booking-panel"
          >
            <h2 className="panel-step" id="specialties-title">
              <span>1</span>Especialidad
            </h2>
            <div className="relative mt-4">
              <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-[#64748B]">
                <SearchIcon />
              </span>
              <input
                aria-label="Buscar especialidad"
                className="field-control field-control--compact field-control--search"
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Buscar especialidad"
                type="search"
                value={query}
              />
            </div>
            <div
              aria-label="Categoría"
              className="mt-3 flex gap-1.5"
              role="group"
            >
              {categories.map((item) => (
                <button
                  aria-pressed={category === item}
                  className={`filter-chip ${
                    category === item ? "filter-chip--active" : ""
                  }`}
                  key={item}
                  onClick={() => setCategory(item)}
                  type="button"
                >
                  {item}
                </button>
              ))}
            </div>
            <div
              className="mt-4 grid grid-cols-2 gap-2"
              role="radiogroup"
              aria-label="Especialidades"
            >
              {visibleSpecialties.map((item) => {
                const active = item.id === specialtyId

                return (
                  <button
                    aria-checked={active}
                    className={`specialty-card ${
                      active ? "specialty-card--active" : ""
                    }`}
                    key={item.id}
                    onClick={() => chooseSpecialty(item.id)}
                    role="radio"
                    type="button"
                  >
                    <span className="specialty-card__icon">
                      <Svg className="size-[18px]">
                        {specialtyIcons[item.icon]}
                      </Svg>
                    </span>
                    <span className="min-w-0 text-left">
                      <span className="block text-[13px] font-semibold leading-4">
                        {item.name}
                      </span>
                      <span className="block text-[11px] text-[#64748B]">
                        {item.category}
                      </span>
                    </span>
                  </button>
                )
              })}
              {visibleSpecialties.length === 0 && (
                <p className="col-span-2 rounded-xl border border-dashed border-[#CBD5E1] p-5 text-center text-sm text-[#64748B]">
                  No hay especialidades que coincidan con la búsqueda.
                </p>
              )}
            </div>
            <p className="mt-auto pt-4 text-[11px] leading-4 text-[#94A3B8]">
              Catálogo de ejemplo con 9 especialidades.
            </p>
          </section>

          <section
            aria-labelledby="availability-title"
            className="booking-panel"
          >
            <div className="flex items-center justify-between gap-4">
              <h2 className="panel-step" id="availability-title">
                <span>2</span>Disponibilidad · {specialty.name}
              </h2>
            </div>

            <div
              aria-label="Profesional"
              className="mt-4 flex gap-2"
              role="radiogroup"
            >
              {[
                {
                  id: "all",

                  name: "Cualquier profesional",

                  cmp: `${specialty.doctors.length} ${
                    specialty.doctors.length === 1
                      ? "profesional"
                      : "profesionales"
                  }`,

                  room: "Todos los consultorios",
                },

                ...specialty.doctors,
              ].map((doctor) => {
                const active = doctorId === doctor.id

                return (
                  <button
                    aria-checked={active}
                    className={`doctor-option ${
                      active ? "doctor-option--active" : ""
                    }`}
                    key={doctor.id}
                    onClick={() => setDoctorId(doctor.id)}
                    role="radio"
                    type="button"
                  >
                    <span className="block truncate text-[13px] font-semibold text-[#0F172A]">
                      {doctor.name}
                    </span>
                    <span
                      className={`mt-0.5 block truncate text-[11px] text-[#64748B] ${
                        doctor.id === "all" ? "" : "font-mono"
                      }`}
                    >
                      {doctor.cmp}
                    </span>
                    <span className="block truncate text-[11px] text-[#64748B]">
                      {doctor.room}
                    </span>
                  </button>
                )
              })}
            </div>

            <div className="mt-5 grid min-h-0 flex-1 grid-cols-[300px_1fr] gap-6 border-t border-[#E2E8F0] pt-5">
              <CalendarGrid
                availability={availability}
                days={days}
                onSelect={setDateKeySelected}
                selectedKey={dateKeySelected}
              />

              <div className="flex min-h-0 flex-col">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-sm font-semibold text-[#0F172A]">
                    {capitalize(longDate.format(selectedDate))}
                  </p>
                  <p className="text-xs text-[#64748B]" aria-live="polite">
                    {day.slots.length
                      ? `${day.slots.length} horarios disponibles`
                      : "Sin horarios"}
                  </p>
                </div>

                {conflictTime && (
                  <div className="conflict-notice mt-3" role="alert">
                    <span className="font-semibold">
                      El horario de las{" "}
                      <span className="font-mono">{conflictTime}</span> acaba de
                      ser reservado por otra solicitud.
                    </span>{" "}
                    Actualizamos los horarios; elige otro disponible.
                  </div>
                )}

                {day.slots.length ? (
                  <div className="slot-scroll mt-4 space-y-4">
                    {slotGroup("Mañana", "07:30 – 13:00", morning)}
                    {slotGroup("Tarde", "14:00 – 18:30", afternoon)}
                  </div>
                ) : (
                  <div className="empty-slots mt-4" role="status">
                    <span className="grid size-12 place-items-center rounded-full bg-[#F1F5F9] text-[#64748B]">
                      <CalendarOffIcon />
                    </span>
                    <p className="mt-3 text-[15px] font-semibold text-[#0F172A]">
                      {empty.title}
                    </p>
                    <p className="mt-1 max-w-[280px] text-[13px] leading-5 text-[#64748B]">
                      {empty.body}
                    </p>
                    {nextAvailable && (
                      <button
                        className="card-action mt-4 px-4"
                        onClick={() =>
                          setDateKeySelected(dateKey(nextAvailable))
                        }
                        type="button"
                      >
                        Ver el {longDate.format(nextAvailable)}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div
              className={`selection-bar ${
                selectedSlot ? "selection-bar--active" : ""
              }`}
              aria-live="polite"
            >
              {selectedSlot && selectedDoctor ? (
                <>
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[#00A896] text-white">
                    <CheckIcon />
                  </span>
                  <p className="min-w-0 flex-1 text-[13px] leading-5 text-[#0F172A]">
                    <span className="font-semibold">
                      Horario seleccionado para {patient.name}:
                    </span>{" "}
                    {capitalize(longDate.format(selectedDate))} ·{" "}
                    <span className="font-mono font-semibold">
                      {selectedSlot.time}
                    </span>{" "}
                    · {specialty.name} · {selectedDoctor.name} ·{" "}
                    {selectedSlot.room}
                  </p>
                  <button
                    aria-haspopup="dialog"
                    className="primary-button button-inline shrink-0 px-5"
                    onClick={() => setReviewOpen(true)}
                    type="button"
                  >
                    Revisar reserva
                  </button>
                </>
              ) : (
                <p className="text-[13px] text-[#64748B]">
                  Selecciona un horario disponible.
                </p>
              )}
            </div>
          </section>
        </div>
      </main>
      <BookingConfirmDialog
        onBack={() => setReviewOpen(false)}
        onBookAnother={() => {
          setReviewOpen(false)

          setSelectedSlot(null)
        }}
        onConfirm={confirmBooking}
        onConflict={handleConflict}
        onFinish={onBack}
        onViewAppointments={onViewAppointments}
        open={reviewOpen}
        summary={summary}
      />
    </div>
  )
}
