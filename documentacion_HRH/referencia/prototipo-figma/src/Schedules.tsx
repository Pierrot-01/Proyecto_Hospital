import { useState } from "react"

import { dateKey, turnsFor, type Specialty, type Shift } from "./bookingData"

import type { Appointment } from "./appointments"

export type Block = { doctor: string; date: string; reason: string }

export default function Schedules({
  catalog,
  change,
  appointments,
  blocks,
  block,
}: {
  catalog: Specialty[]
  change: (c: Specialty[]) => void
  appointments: Appointment[]
  blocks: Block[]
  block: (b: Block) => void
}) {
  const [tab, setTab] = useState<"turns" | "specialties" | "doctors">("turns")

  const [specialty, setSpecialty] = useState(catalog[0]?.id ?? "cardiologia")

  const service = catalog.find((s) => s.id === specialty) ?? catalog[0]

  const [doctorId, setDoctor] = useState(service?.doctors[0]?.id ?? "")

  const doctor =
    service?.doctors.find((d) => d.id === doctorId) ?? service?.doctors[0]

  const [day, setDay] = useState(1)

  const [shift, setShift] = useState<Shift>("morning")

  const [chosenRoom, setRoom] = useState("")

  const room = chosenRoom || doctor?.room || "Consultorio 101 · Pabellón A"

  const rooms = [
    ...new Set(catalog.flatMap((s) => s.doctors.map((d) => d.room))),
  ]

  const [interval, setInterval] = useState(20)

  const [date, setDate] = useState(dateKey(new Date()))

  const [reason, setReason] = useState("")

  const [confirm, setConfirm] = useState(false)

  const [note, tell] = useState("")

  // Form states for US1 (Specialty creation)
  const [newSpecCode, setNewSpecCode] = useState("")
  const [newSpecName, setNewSpecName] = useState("")
  const [newSpecCategory, setNewSpecCategory] = useState<"Clínicas" | "Quirúrgicas" | "Apoyo">("Clínicas")

  // Form states for US2 (Doctor linking)
  const [newDocName, setNewDocName] = useState("")
  const [newDocCmp, setNewDocCmp] = useState("")
  const [newDocRne, setNewDocRne] = useState("")
  const [newDocSpec, setNewDocSpec] = useState(catalog[0]?.id ?? "cardiologia")
  const [newDocRoom, setNewDocRoom] = useState("Consultorio 104 · Pabellón A")

  const days = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"]

  const times = { morning: "07:30–13:00", afternoon: "14:00–18:30" }

  const affected = appointments.filter(
    (a) =>
      a.doctorId === doctor?.id && a.date === date && a.status === "PROGRAMADA",
  )

  function addTurn() {
    if (!doctor) return

    // SDD 003 US3 Escenario 4: Validación matemática de divisibilidad exacta de la franja horaria
    const shiftMinutes = shift === "morning" ? 330 : 270 // 07:30-13:00 (330 min) / 14:00-18:30 (270 min)
    if (shiftMinutes % interval !== 0) {
      return tell(
        `El intervalo seleccionado (${interval} min) no divide exactamente la duración de la franja (${shiftMinutes} min · ${times[shift]}). Por exigencia del SDD 003 (US3, escenario 4), el rango debe ser exactamente divisible. Selecciona 10, 15 o 30 minutos.`,
      )
    }

    if (turnsFor(doctor, day).some((t) => t.shift === shift))
      return tell("El profesional ya tiene un turno en esa franja.")

    if (
      catalog.some((s) =>
        s.doctors.some((d) =>
          turnsFor(d, day).some((t) => t.room === room && t.shift === shift),
        ),
      )
    )
      return tell("El consultorio está ocupado en esa franja.")

    change(
      catalog.map((s) =>
        s.id !== service.id
          ? s
          : {
              ...s,
              doctors: s.doctors.map((d) =>
                d.id !== doctor.id
                  ? d
                  : {
                      ...d,
                      extraTurns: {
                        ...d.extraTurns,
                        [day]: [
                          ...(d.extraTurns?.[day] ?? []),
                          { shift, room, interval },
                        ],
                      },
                    },
              ),
            },
      ),
    )

    tell("Turno agregado exitosamente a la disponibilidad asistencial.")
  }

  function handleCreateSpecialty(e: React.FormEvent) {
    e.preventDefault()
    const id = newSpecCode.toLowerCase().replace(/[^a-z0-9]/g, "-")
    if (catalog.some((s) => s.id === id || s.name.toLowerCase() === newSpecName.toLowerCase())) {
      return tell("Error: Ya existe una especialidad con ese código o nombre (SDD 003, US1 escenario 2).")
    }

    const newSpecialty: Specialty = {
      id,
      name: newSpecName.trim(),
      category: newSpecCategory,
      icon: "stethoscope",
      doctors: [],
    }

    change([...catalog, newSpecialty])
    setNewSpecCode("")
    setNewSpecName("")
    tell(`Especialidad ${newSpecialty.name} registrada en estado ACTIVA (SDD 003, US1).`)
  }

  function handleLinkDoctor(e: React.FormEvent) {
    e.preventDefault()
    if (!newDocCmp.trim() || !newDocName.trim()) {
      return tell("Completa el nombre y número de colegiatura CMP del médico.")
    }

    const docId = `dr-${Date.now().toString().slice(-4)}`
    const updated = catalog.map((s) => {
      if (s.id === newDocSpec) {
        return {
          ...s,
          doctors: [
            ...s.doctors,
            {
              id: docId,
              name: newDocName.trim(),
              cmp: newDocCmp.trim().toUpperCase(),
              room: newDocRoom.trim(),
              schedule: { 1: "morning" as const, 3: "morning" as const },
            },
          ],
        }
      }
      return s
    })

    change(updated)
    setNewDocName("")
    setNewDocCmp("")
    setNewDocRne("")
    tell(`Médico ${newDocName} vinculado exitosamente con CMP ${newDocCmp} y RNE ${newDocRne || "N/A"} (SDD 003, US2).`)
  }

  function selectDoctor(id: string) {
    setDoctor(id)
    setRoom("")
    setConfirm(false)
    tell("")
  }

  return (
    <main className="work">
      <header>
        <small>Portal Asistencial y Administrativo · Jefatura y Admisión</small>
        <h1>Programación Médica, Agendas y Consultorios (P08)</h1>
        <p>
          Administración integral de especialidades, nómina médica, parrilla horaria y bloqueos de
          agenda (SDD 003, US1 a US4).
        </p>
      </header>

      {/* Tabs navigation */}
      <div className="flex gap-2 my-5 border-b border-[#E2E8F0] pb-3">
        <button
          type="button"
          onClick={() => {
            setTab("turns")
            tell("")
          }}
          className={`px-4 py-2 text-sm font-semibold rounded-lg transition ${
            tab === "turns"
              ? "bg-[#0A4D68] text-white"
              : "text-[#64748B] hover:bg-black/5"
          }`}
        >
          Parrilla y Turnos Semanales
        </button>
        <button
          type="button"
          onClick={() => {
            setTab("specialties")
            tell("")
          }}
          className={`px-4 py-2 text-sm font-semibold rounded-lg transition ${
            tab === "specialties"
              ? "bg-[#0A4D68] text-white"
              : "text-[#64748B] hover:bg-black/5"
          }`}
        >
          Gestión de Especialidades (US1)
        </button>
        <button
          type="button"
          onClick={() => {
            setTab("doctors")
            tell("")
          }}
          className={`px-4 py-2 text-sm font-semibold rounded-lg transition ${
            tab === "doctors"
              ? "bg-[#0A4D68] text-white"
              : "text-[#64748B] hover:bg-black/5"
          }`}
        >
          Vinculación Médica CMP/RNE (US2)
        </button>
      </div>

      {note && (
        <p role="status" className="notice">
          {note}
        </p>
      )}

      {tab === "turns" && (
        <>
          <div className="actions">
            <label>
              Especialidad
              <select
                value={specialty}
                onChange={(e) => {
                  setSpecialty(e.target.value)
                  const spec = catalog.find((s) => s.id === e.target.value)
                  if (spec?.doctors[0]) selectDoctor(spec.doctors[0].id)
                }}
              >
                {catalog.map((s) => (
                  <option value={s.id} key={s.id}>
                    {s.name} ({s.category})
                  </option>
                ))}
              </select>
            </label>
            <label>
              Profesional
              <select
                value={doctor?.id ?? ""}
                onChange={(e) => selectDoctor(e.target.value)}
              >
                {service?.doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} · {d.cmp}
                  </option>
                ))}
                {!service?.doctors.length && <option value="">Sin médicos asignados</option>}
              </select>
            </label>
          </div>

          <div className="clinical-grid mt-5">
            <article className="sheet">
              <small>{doctor?.room ?? "Consultorio sin asignar"}</small>
              <h2>Parrilla semanal</h2>
              {doctor ? (
                days.map((d, i) => (
                  <div className="data-row" key={d}>
                    <strong>{d}</strong>
                    <span>
                      {turnsFor(doctor, i + 1)
                        .map(
                          (t) =>
                            times[t.shift] +
                            " · " +
                            t.room +
                            " · " +
                            t.interval +
                            " min",
                        )
                        .join(" / ") || "Sin turno asignado"}
                    </span>
                  </div>
                ))
              ) : (
                <p className="text-sm text-[#64748B]">No hay médico seleccionado.</p>
              )}
            </article>

            <article className="sheet">
              <h2>Asignar turno semanal (US3)</h2>
              <label>
                Día
                <select value={day} onChange={(e) => setDay(+e.target.value)}>
                  {days.map((d, i) => (
                    <option value={i + 1} key={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Franja horaria
                <select
                  value={shift}
                  onChange={(e) => setShift(e.target.value as Shift)}
                >
                  <option value="morning">Mañana · {times.morning} (330 min)</option>
                  <option value="afternoon">Tarde · {times.afternoon} (270 min)</option>
                </select>
              </label>
              <label>
                Consultorio físico
                <select value={room} onChange={(e) => setRoom(e.target.value)}>
                  {rooms.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </label>
              <label>
                Intervalo promedio de cupo (Regla de divisibilidad US3)
                <select
                  value={interval}
                  onChange={(e) => setInterval(+e.target.value)}
                >
                  {[10, 15, 20, 30].map((i) => (
                    <option key={i} value={i}>
                      {i} minutos {i === 20 ? "(no divisible en franja 330 min)" : "(divisible)"}
                    </option>
                  ))}
                </select>
              </label>
              <button className="solid" onClick={addTurn} disabled={!doctor}>
                Agregar turno
              </button>
            </article>
          </div>

          <section className="sheet mt-6">
            <h2>Bloqueo por fuerza mayor (US4)</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (!doctor) return tell("Selecciona un médico para bloquear fecha.")
                if (blocks.some((b) => b.doctor === doctor.id && b.date === date))
                  return tell("Esta fecha ya está bloqueada.")
                if (!reason.trim()) return tell("Indica el motivo del bloqueo.")
                if (
                  !turnsFor(doctor, new Date(date + "T12:00:00").getDay()).length &&
                  !affected.length
                )
                  return tell("No hay turno ni citas en esa fecha.")
                if (!confirm) {
                  setConfirm(true)
                  return
                }
                block({ doctor: doctor.id, date, reason: reason.trim() })
                setReason("")
                setConfirm(false)
                tell(
                  "Fecha bloqueada y citas afectadas canceladas por el hospital (CANCELADA_HOSPITAL).",
                )
              }}
            >
              <div className="actions">
                <label>
                  Fecha
                  <input
                    type="date"
                    required
                    min={dateKey(new Date())}
                    value={date}
                    onChange={(e) => {
                      setDate(e.target.value)
                      setConfirm(false)
                    }}
                  />
                </label>
                <label>
                  Motivo institucional
                  <input
                    required
                    placeholder="Ej. Descanso médico / Mantenimiento de consultorio"
                    value={reason}
                    onChange={(e) => {
                      setReason(e.target.value)
                      setConfirm(false)
                    }}
                  />
                </label>
              </div>
              {confirm && (
                <p className="notice">
                  Se cerrará la disponibilidad del profesional para esa fecha. Citas
                  que se cancelarán: {affected.length}.
                </p>
              )}
              <button>{confirm ? "Confirmar bloqueo" : "Revisar impacto"}</button>
            </form>
            {blocks
              .filter((b) => b.doctor === doctor?.id)
              .map((b) => (
                <div key={b.date} className="data-row">
                  <strong>{b.date}</strong>
                  {b.reason}
                </div>
              ))}
          </section>
        </>
      )}

      {tab === "specialties" && (
        <div className="space-y-6">
          <section className="sheet">
            <h2 className="text-lg font-bold text-[#0F172A] mb-3">
              Alta de nueva especialidad médica (SDD 003, US1)
            </h2>
            <form onSubmit={handleCreateSpecialty} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <label>
                  Código institucional
                  <input
                    required
                    placeholder="Ej. GERIAT"
                    value={newSpecCode}
                    onChange={(e) => setNewSpecCode(e.target.value.toUpperCase())}
                    className="field-control"
                  />
                </label>
                <label>
                  Nombre oficial
                  <input
                    required
                    placeholder="Ej. Geriatría y Gerontología"
                    value={newSpecName}
                    onChange={(e) => setNewSpecName(e.target.value)}
                    className="field-control"
                  />
                </label>
                <label>
                  Categoría asistencial
                  <select
                    value={newSpecCategory}
                    onChange={(e) =>
                      setNewSpecCategory(e.target.value as "Clínicas" | "Quirúrgicas" | "Apoyo")
                    }
                    className="field-control"
                  >
                    <option value="Clínicas">Especialidad Clínica</option>
                    <option value="Quirúrgicas">Especialidad Quirúrgica</option>
                    <option value="Apoyo">Especialidad de Apoyo / Triaje</option>
                  </select>
                </label>
              </div>
              <button type="submit" className="solid">
                Registrar especialidad
              </button>
            </form>
          </section>

          <section className="sheet overflow-x-auto">
            <h2 className="text-lg font-bold text-[#0F172A] mb-3">
              Catálogo de Especialidades Registradas ({catalog.length})
            </h2>
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[#64748B] text-xs uppercase tracking-wider">
                  <th className="py-2.5 px-3">Código / ID</th>
                  <th className="py-2.5 px-3">Nombre</th>
                  <th className="py-2.5 px-3">Categoría</th>
                  <th className="py-2.5 px-3">Médicos asignados</th>
                  <th className="py-2.5 px-3">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {catalog.map((s) => (
                  <tr key={s.id} className="hover:bg-black/[0.02]">
                    <td className="py-2.5 px-3 font-mono text-xs">{s.id.toUpperCase()}</td>
                    <td className="py-2.5 px-3 font-medium text-[#0F172A]">{s.name}</td>
                    <td className="py-2.5 px-3 text-xs">{s.category}</td>
                    <td className="py-2.5 px-3 text-xs">{s.doctors.length} médico(s)</td>
                    <td className="py-2.5 px-3">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-[#00A896]/15 text-[#007A6E]">
                        ACTIVA
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      )}

      {tab === "doctors" && (
        <div className="space-y-6">
          <section className="sheet">
            <h2 className="text-lg font-bold text-[#0F172A] mb-3">
              Vinculación de Profesional Médico y Credenciales (SDD 003, US2)
            </h2>
            <form onSubmit={handleLinkDoctor} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                <label>
                  Nombres del profesional
                  <input
                    required
                    placeholder="Ej. Dr. Mario Silva Romero"
                    value={newDocName}
                    onChange={(e) => setNewDocName(e.target.value)}
                    className="field-control"
                  />
                </label>
                <label>
                  Colegiatura (CMP)
                  <input
                    required
                    placeholder="Ej. CMP 048291"
                    value={newDocCmp}
                    onChange={(e) => setNewDocCmp(e.target.value)}
                    className="field-control"
                  />
                </label>
                <label>
                  Registro Especialista (RNE)
                  <input
                    placeholder="Ej. RNE 021940"
                    value={newDocRne}
                    onChange={(e) => setNewDocRne(e.target.value)}
                    className="field-control"
                  />
                </label>
                <label>
                  Especialidad asignada
                  <select
                    value={newDocSpec}
                    onChange={(e) => setNewDocSpec(e.target.value)}
                    className="field-control"
                  >
                    {catalog.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label>
                  Consultorio físico asignado
                  <input
                    required
                    placeholder="Ej. Consultorio 104 · Pabellón A"
                    value={newDocRoom}
                    onChange={(e) => setNewDocRoom(e.target.value)}
                    className="field-control"
                  />
                </label>
                <div className="flex items-end">
                  <button type="submit" className="solid w-full">
                    Vincular médico a especialidad
                  </button>
                </div>
              </div>
            </form>
          </section>

          <section className="sheet overflow-x-auto">
            <h2 className="text-lg font-bold text-[#0F172A] mb-3">
              Nómina de Médicos y Consultorios Asignados
            </h2>
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[#64748B] text-xs uppercase tracking-wider">
                  <th className="py-2.5 px-3">Médico</th>
                  <th className="py-2.5 px-3">Credenciales</th>
                  <th className="py-2.5 px-3">Especialidad</th>
                  <th className="py-2.5 px-3">Consultorio</th>
                  <th className="py-2.5 px-3">Días con turno</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {catalog.flatMap((s) =>
                  s.doctors.map((d) => (
                    <tr key={`${s.id}-${d.id}`} className="hover:bg-black/[0.02]">
                      <td className="py-2.5 px-3 font-semibold text-[#0F172A]">{d.name}</td>
                      <td className="py-2.5 px-3 font-mono text-xs">{d.cmp}</td>
                      <td className="py-2.5 px-3 text-xs">{s.name}</td>
                      <td className="py-2.5 px-3 text-xs">{d.room}</td>
                      <td className="py-2.5 px-3 text-xs">
                        {Object.keys(d.schedule).length} día(s) base
                      </td>
                    </tr>
                  )),
                )}
              </tbody>
            </table>
          </section>
        </div>
      )}
    </main>
  )
}
