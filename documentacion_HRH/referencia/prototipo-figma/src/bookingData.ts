export type Category = "Clínicas" | "Quirúrgicas" | "Apoyo"

export type Shift = "morning" | "afternoon"

export type Doctor = {
  id: string

  name: string

  cmp: string

  room: string

  // Weekday (0 = Sunday) → programmed shift.

  extraTurns?: Partial<Record<number, {
    shift: Shift
    room: string
    interval: number
  }[]>>

  schedule: Partial<Record<number, Shift>>
}

export type Specialty = {
  id: string

  name: string

  category: Category

  icon: string

  doctors: Doctor[]
}

export type Slot = {
  time: string

  doctorId: string

  room: string
}

export type DayAvailability = {
  slots: Slot[]

  reason?: "holiday" | "no-schedule" | "fully-booked"
}

// Catálogo de demostración de 24 especialidades para evaluación del prototipo.
// Estructura tomada de seeds de prueba del proyecto (13 Clínicas, 9 Quirúrgicas, 2 de Apoyo).
// Pendiente de contraste y validación con la resolución de cartera de servicios oficial del hospital.

export const specialties: Specialty[] = [
  // --- Especialidades Clínicas (13) ---
  {
    id: "cardiologia",
    name: "Cardiología",
    category: "Clínicas",
    icon: "heart",
    doctors: [
      {
        id: "dr-salazar",
        name: "Dr. Andrés Salazar Vega",
        cmp: "CMP 041872",
        room: "Consultorio 104 · Pabellón A",
        schedule: { 1: "morning", 3: "morning", 5: "afternoon" },
      },
      {
        id: "dra-paredes",
        name: "Dra. Lucía Paredes Ríos",
        cmp: "CMP 052317",
        room: "Consultorio 102 · Pabellón A",
        schedule: { 2: "afternoon", 4: "morning", 6: "morning" },
      },
    ],
  },
  {
    id: "pediatria",
    name: "Pediatría",
    category: "Clínicas",
    icon: "child",
    doctors: [
      {
        id: "dra-castillo",
        name: "Dra. Carmen Castillo Núñez",
        cmp: "CMP 038954",
        room: "Consultorio 210 · Pabellón B",
        schedule: { 1: "morning", 2: "morning", 4: "afternoon" },
      },
      {
        id: "dr-montoya",
        name: "Dr. Raúl Montoya Silva",
        cmp: "CMP 060128",
        room: "Consultorio 212 · Pabellón B",
        schedule: { 3: "afternoon", 5: "morning", 6: "morning" },
      },
    ],
  },
  {
    id: "medicina-interna",
    name: "Medicina Interna",
    category: "Clínicas",
    icon: "stethoscope",
    doctors: [
      {
        id: "dr-chavez",
        name: "Dr. Jorge Chávez Lozano",
        cmp: "CMP 029461",
        room: "Consultorio 106 · Pabellón A",
        schedule: { 1: "afternoon", 2: "morning", 3: "morning", 5: "morning" },
      },
      {
        id: "dra-flores",
        name: "Dra. María Flores Ruiz",
        cmp: "CMP 048912",
        room: "Consultorio 108 · Pabellón A",
        schedule: { 2: "afternoon", 4: "afternoon", 6: "morning" },
      },
    ],
  },
  {
    id: "neumologia",
    name: "Neumología",
    category: "Clínicas",
    icon: "leaf",
    doctors: [
      {
        id: "dr-perez",
        name: "Dr. Guillermo Pérez Dávila",
        cmp: "CMP 045129",
        room: "Consultorio 201 · Pabellón B",
        schedule: { 1: "morning", 3: "afternoon", 5: "morning" },
      },
    ],
  },
  {
    id: "gastroenterologia",
    name: "Gastroenterología",
    category: "Clínicas",
    icon: "stethoscope",
    doctors: [
      {
        id: "dra-mendoza",
        name: "Dra. Sonia Mendoza Cieza",
        cmp: "CMP 051480",
        room: "Consultorio 203 · Pabellón B",
        schedule: { 2: "morning", 4: "morning", 6: "morning" },
      },
    ],
  },
  {
    id: "nefrologia",
    name: "Nefrología",
    category: "Clínicas",
    icon: "stethoscope",
    doctors: [
      {
        id: "dr-castro",
        name: "Dr. Humberto Castro Viteri",
        cmp: "CMP 039821",
        room: "Consultorio 205 · Pabellón B",
        schedule: { 1: "afternoon", 3: "morning", 5: "afternoon" },
      },
    ],
  },
  {
    id: "neurologia",
    name: "Neurología",
    category: "Clínicas",
    icon: "brain",
    doctors: [
      {
        id: "dra-benites",
        name: "Dra. Patricia Benites Cruz",
        cmp: "CMP 047390",
        room: "Consultorio 301 · Pabellón C",
        schedule: { 2: "morning", 4: "morning" },
      },
    ],
  },
  {
    id: "endocrinologia",
    name: "Endocrinología",
    category: "Clínicas",
    icon: "stethoscope",
    doctors: [
      {
        id: "dr-navarro",
        name: "Dr. Alejandro Navarro Ruiz",
        cmp: "CMP 042617",
        room: "Consultorio 303 · Pabellón C",
        schedule: { 1: "morning", 4: "morning", 5: "morning" },
      },
    ],
  },
  {
    id: "reumatologia",
    name: "Reumatología",
    category: "Clínicas",
    icon: "bone",
    doctors: [
      {
        id: "dra-gutierrez",
        name: "Dra. Beatriz Gutiérrez Vela",
        cmp: "CMP 053210",
        room: "Consultorio 305 · Pabellón C",
        schedule: { 2: "afternoon", 4: "afternoon" },
      },
    ],
  },
  {
    id: "hematologia",
    name: "Hematología",
    category: "Clínicas",
    icon: "heart",
    doctors: [
      {
        id: "dr-palacios",
        name: "Dr. César Palacios León",
        cmp: "CMP 036841",
        room: "Consultorio 307 · Pabellón C",
        schedule: { 3: "morning", 5: "morning" },
      },
    ],
  },
  {
    id: "dermatologia",
    name: "Dermatología",
    category: "Clínicas",
    icon: "leaf",
    doctors: [
      {
        id: "dra-alvarez",
        name: "Dra. Mónica Álvarez Saavedra",
        cmp: "CMP 049512",
        room: "Consultorio 309 · Pabellón C",
        schedule: { 1: "morning", 3: "morning", 6: "morning" },
      },
    ],
  },
  {
    id: "alergologia",
    name: "Alergología e Inmunología",
    category: "Clínicas",
    icon: "leaf",
    doctors: [
      {
        id: "dr-cabrera",
        name: "Dr. Roberto Cabrera Díaz",
        cmp: "CMP 044789",
        room: "Consultorio 311 · Pabellón C",
        schedule: { 2: "morning", 4: "morning" },
      },
    ],
  },
  {
    id: "psiquiatria",
    name: "Psiquiatría",
    category: "Clínicas",
    icon: "chat",
    doctors: [
      {
        id: "dra-rios",
        name: "Dra. Lorena Ríos Campos",
        cmp: "CMP 050143",
        room: "Consultorio 315 · Pabellón C",
        schedule: { 1: "afternoon", 3: "afternoon", 5: "afternoon" },
      },
    ],
  },

  // --- Especialidades Quirúrgicas (9) ---
  {
    id: "cirugia-general",
    name: "Cirugía General",
    category: "Quirúrgicas",
    icon: "scalpel",
    doctors: [
      {
        id: "dr-ramos",
        name: "Dr. Miguel Ramos Távara",
        cmp: "CMP 035612",
        room: "Consultorio 401 · Pabellón D",
        schedule: { 1: "morning", 4: "afternoon" },
      },
    ],
  },
  {
    id: "ginecologia",
    name: "Ginecología y Obstetricia",
    category: "Quirúrgicas",
    icon: "child",
    doctors: [
      {
        id: "dra-saucedo",
        name: "Dra. Teresa Saucedo Polo",
        cmp: "CMP 041289",
        room: "Consultorio 403 · Pabellón D",
        schedule: { 1: "morning", 2: "morning", 4: "morning", 6: "morning" },
      },
    ],
  },
  {
    id: "traumatologia",
    name: "Traumatología y Ortopedia",
    category: "Quirúrgicas",
    icon: "bone",
    doctors: [
      {
        id: "dra-vilchez",
        name: "Dra. Rocío Vílchez Bravo",
        cmp: "CMP 058843",
        room: "Consultorio 405 · Pabellón D",
        schedule: { 2: "afternoon", 5: "morning" },
      },
    ],
  },
  {
    id: "urologia",
    name: "Urología",
    category: "Quirúrgicas",
    icon: "scalpel",
    doctors: [
      {
        id: "dr-bocanegra",
        name: "Dr. Víctor Bocanegra Díaz",
        cmp: "CMP 037920",
        room: "Consultorio 407 · Pabellón D",
        schedule: { 1: "morning", 3: "morning", 5: "morning" },
      },
    ],
  },
  {
    id: "oftalmologia",
    name: "Oftalmología",
    category: "Quirúrgicas",
    icon: "eye",
    doctors: [
      {
        id: "dr-cornejo",
        name: "Dr. Luis Cornejo Alva",
        cmp: "CMP 044105",
        room: "Consultorio 408 · Pabellón D",
        schedule: { 3: "morning", 6: "morning" },
      },
    ],
  },
  {
    id: "otorrinolaringologia",
    name: "Otorrinolaringología",
    category: "Quirúrgicas",
    icon: "stethoscope",
    doctors: [
      {
        id: "dra-medina",
        name: "Dra. Claudia Medina Hoyos",
        cmp: "CMP 048312",
        room: "Consultorio 410 · Pabellón D",
        schedule: { 2: "morning", 4: "afternoon" },
      },
    ],
  },
  {
    id: "cirugia-cardiovascular",
    name: "Cirugía Cardiovascular",
    category: "Quirúrgicas",
    icon: "heart",
    doctors: [
      {
        id: "dr-vasquez",
        name: "Dr. Julio Vásquez Peralta",
        cmp: "CMP 039140",
        room: "Consultorio 412 · Pabellón D",
        schedule: { 1: "afternoon", 5: "morning" },
      },
    ],
  },
  {
    id: "cirugia-plastica",
    name: "Cirugía Plástica y Quemados",
    category: "Quirúrgicas",
    icon: "scalpel",
    doctors: [
      {
        id: "dra-zelada",
        name: "Dra. Karen Zelada Silva",
        cmp: "CMP 052490",
        room: "Consultorio 414 · Pabellón D",
        schedule: { 2: "morning", 6: "morning" },
      },
    ],
  },
  {
    id: "cirugia-cabeza-cuello",
    name: "Cirugía de Cabeza y Cuello",
    category: "Quirúrgicas",
    icon: "scalpel",
    doctors: [
      {
        id: "dr-bustamante",
        name: "Dr. Ernesto Bustamante Quiroz",
        cmp: "CMP 040715",
        room: "Consultorio 416 · Pabellón D",
        schedule: { 3: "afternoon", 5: "afternoon" },
      },
    ],
  },

  // --- Especialidades de Apoyo y Triaje (2) ---
  {
    id: "medicina-general",
    name: "Medicina General",
    category: "Apoyo",
    icon: "stethoscope",
    doctors: [
      {
        id: "dr-diaz",
        name: "Dr. Marco Díaz Tenorio",
        cmp: "CMP 054120",
        room: "Consultorio 101 · Pabellón A",
        schedule: { 1: "morning", 2: "morning", 3: "morning", 4: "morning", 5: "morning", 6: "morning" },
      },
    ],
  },
  {
    id: "medicina-fisica",
    name: "Medicina Física y Rehabilitación",
    category: "Apoyo",
    icon: "bone",
    doctors: [
      {
        id: "dra-chunga",
        name: "Dra. Silvia Chunga Bernal",
        cmp: "CMP 046890",
        room: "Consultorio 110 · Pabellón A",
        schedule: { 1: "afternoon", 3: "afternoon", 5: "morning" },
      },
    ],
  },
]

// Peruvian national holidays inside a typical 30-day horizon (MM-DD).

const holidays: Record<string, string> = {
  "12-08": "Inmaculada Concepción",

  "12-09": "Batalla de Ayacucho",

  "12-25": "Navidad",

  "01-01": "Año Nuevo",
}

export function holidayName(date: Date) {
  const key = `${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`

  return holidays[key]
}

function hash(value: string) {
  let result = 0

  for (const char of value) result = (result * 31 + char.charCodeAt(0)) >>> 0

  return result
}

function shiftTimes(shift: Shift, interval = 20) {
  // Shifts from SDD 002 US1: morning 07:30–13:00, afternoon 14:00–18:30, 20-min slots.

  const [start, end] = shift === "morning" ? [450, 780] : [840, 1110]

  const times: string[] = []

  for (let minutes = start; minutes + interval <= end; minutes += interval) {
    times.push(
      `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`,
    )
  }

  return times
}

export function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
}

export function availabilityFor(
  doctors: Doctor[],

  date: Date,

  fullyBookedKey: string,
): DayAvailability {
  if (holidayName(date)) return { slots: [], reason: "holiday" }

  const programmed = doctors.filter(
    (doctor) => turnsFor(doctor, date.getDay()).length,
  )

  if (programmed.length === 0) return { slots: [], reason: "no-schedule" }

  if (dateKey(date) === fullyBookedKey)
    return { slots: [], reason: "fully-booked" }

  const slots = programmed.flatMap((doctor) =>
    turnsFor(doctor, date.getDay()).flatMap((turn) =>
      shiftTimes(turn.shift, turn.interval)

        // Reserved slots are not listed: only DISPONIBLE slots are returned.

        .filter(
          (time) => hash(`${doctor.id}-${dateKey(date)}-${time}`) % 3 !== 0,
        )

        .map((time) => ({ time, doctorId: doctor.id, room: turn.room })),
    ),
  )

  return {
    slots: slots.sort((a, b) => a.time.localeCompare(b.time)),

    reason: slots.length === 0 ? "fully-booked" : undefined,
  }
}

export function turnsFor(doctor: Doctor, day: number) {
  const base = doctor.schedule[day]

  return [
    ...(base ? [{ shift: base, room: doctor.room, interval: 20 }] : []),
    ...(doctor.extraTurns?.[day] ?? []),
  ]
}
