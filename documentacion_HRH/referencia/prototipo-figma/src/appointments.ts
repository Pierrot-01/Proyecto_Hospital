// Status names follow the catalog (P04). SDD 002 calls them RESERVADA / CANCELADO.

export type AppointmentStatus = "PROGRAMADA" | "ATENDIDA" | "CANCELADA_PACIENTE" | "CANCELADA_HOSPITAL" | "AUSENTE"

export type Appointment = {
  code: string

  patientId: string

  patientName: string

  patientDetail: string

  insurance?: "SIS" | "PARTICULAR" | "OTRO"

  requesterName?: string

  specialty: string

  doctorId: string

  doctorName: string

  doctorCmp: string

  room: string

  // Local date (YYYY-MM-DD) and time (HH:MM) of the reserved slot.

  date: string

  time: string

  status: AppointmentStatus

  cancelReason?: string
}

export const statusLabels: Record<AppointmentStatus, string> = {
  PROGRAMADA: "Programada",

  ATENDIDA: "Atendida",

  CANCELADA_PACIENTE: "Cancelada por el paciente",

  CANCELADA_HOSPITAL: "Cancelada por el hospital",

  AUSENTE: "Ausente",
}

export const CANCELLATION_HOURS = 24

export function appointmentDate(
  appointment: Pick<Appointment, "date" | "time">,
) {
  const [year, month, day] = appointment.date.split("-").map(Number)

  const [hours, minutes] = appointment.time.split(":").map(Number)

  return new Date(year, month - 1, day, hours, minutes)
}

export function hoursUntil(appointment: Pick<Appointment, "date" | "time">) {
  return (appointmentDate(appointment).getTime() - Date.now()) / 36e5
}

// SDD 002 · US3: web cancellation only with at least 24 hours of anticipation.

export function canCancelOnline(appointment: Appointment) {
  return (
    appointment.status === "PROGRAMADA" &&
    hoursUntil(appointment) >= CANCELLATION_HOURS
  )
}

export function slotKeyFor(
  appointment: Pick<Appointment, "doctorId" | "date" | "time">,
) {
  return `${appointment.doctorId}|${appointment.date}|${appointment.time}`
}

function offsetDate(days: number) {
  const date = new Date()

  date.setDate(date.getDate() + days)

  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
}

function nextPediatricMorning() {
  const day = new Date()
  day.setDate(day.getDate() + 2)

  while (![1, 2].includes(day.getDay())) day.setDate(day.getDate() + 1)

  return dateKey(day)
}

import { dateKey } from "./bookingData"

// Coverage values belong only to the fictitious demo records.

export function sampleCoverage(id: string): Appointment["insurance"] {
  const profiles: Record<string, Appointment["insurance"]> = {
    "45872163": "SIS",
    "78451236": "SIS",
    "18523647": "PARTICULAR",
  }

  return profiles[id]
}

// Fictitious seed data relative to today, covering every status in the catalog.

export const initialAppointments: Appointment[] = [
  {
    code: "CIT-2026-000412",

    patientId: "78451236",

    patientName: "Mateo Quispe Rojas",

    patientDetail: "Hijo menor de edad",

    requesterName: "Rosa Elena Quispe Huamán",

    specialty: "Pediatría",

    doctorId: "dra-castillo",

    doctorName: "Dra. Carmen Castillo Núñez",

    doctorCmp: "CMP 038954",

    room: "Consultorio 210 · Pabellón B",

    date: nextPediatricMorning(),

    time: "09:10",

    status: "PROGRAMADA",
  },

  {
    code: "CIT-2026-000371",

    patientId: "45872163",

    patientName: "Rosa Elena Quispe Huamán",

    patientDetail: "Titular",

    specialty: "Medicina Interna",

    doctorId: "dr-chavez",

    doctorName: "Dr. Jorge Chávez Lozano",

    doctorCmp: "CMP 029461",

    room: "Consultorio 106 · Pabellón A",

    date: offsetDate(-9),

    time: "08:30",

    status: "ATENDIDA",
  },

  {
    code: "CIT-2026-000344",

    patientId: "78451236",

    patientName: "Mateo Quispe Rojas",

    patientDetail: "Hijo menor de edad",

    requesterName: "Rosa Elena Quispe Huamán",

    specialty: "Oftalmología",

    doctorId: "dr-cornejo",

    doctorName: "Dr. Luis Cornejo Alva",

    doctorCmp: "CMP 044105",

    room: "Consultorio 408 · Pabellón D",

    date: offsetDate(-18),

    time: "10:10",

    status: "CANCELADA_PACIENTE",

    cancelReason: "Cruce con horario escolar",
  },

  {
    code: "CIT-2026-000318",

    patientId: "18523647",

    patientName: "Juana Huamán Torres",

    patientDetail: "Adulto mayor a cargo",

    requesterName: "Rosa Elena Quispe Huamán",

    specialty: "Cardiología",

    doctorId: "dr-salazar",

    doctorName: "Dr. Andrés Salazar Vega",

    doctorCmp: "CMP 041872",

    room: "Consultorio 104 · Pabellón A",

    date: offsetDate(-27),

    time: "07:50",

    status: "CANCELADA_HOSPITAL",

    cancelReason: "Descanso médico no programado del profesional",
  },

  {
    code: "CIT-2026-000287",

    patientId: "45872163",

    patientName: "Rosa Elena Quispe Huamán",

    patientDetail: "Titular",

    specialty: "Nutrición",

    doctorId: "lic-sanchez",

    doctorName: "Lic. Elena Sánchez Mori",

    doctorCmp: "CNP 08812",

    room: "Consultorio 115 · Pabellón A",

    date: offsetDate(-41),

    time: "15:20",

    status: "AUSENTE",
  },
]
