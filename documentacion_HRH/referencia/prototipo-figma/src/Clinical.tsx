import { useEffect, useState } from "react"

import { dateKey } from "./bookingData"
import { retainRadiologyAssets, canPerformClinicalAction } from "./prototypeDomain"

import {
  initialResults,
  type DiagnosticResult,
  type ResultCategory,
} from "./results"

export const persons = [
  { id: "78451236", name: "Mateo Quispe Rojas" },

  { id: "45872163", name: "Rosa Elena Quispe Huamán" },

  { id: "18523647", name: "Juana Huamán Torres" },
]

const signers = {
  laboratory: {
    signer: "Dra. Verónica Alarcón Ruiz",
    signerCmp: "CMP 046218",
    signerRne: "RNE 023145",
    role: "Médico Patólogo Clínico",
  },

  imaging: {
    signer: "Dr. Fernando Ugaz Medina",
    signerCmp: "CMP 039507",
    signerRne: "RNE 019842",
    role: "Médico Radiólogo",
  },
}

export type Study = DiagnosticResult & {
  title: string

  revision: number

  rejected?: string

  previous?: string

  pdf?: File

  history?: { revision: number; reason?: string; pdf?: File; photos?: File[] }[]

  photos?: File[]
}

const patientSamples: Study[] = initialResults.map((r) => ({
  ...r,
  title: r.details?.testType ?? "Hemograma de control",
  revision: 1,
}))

export const studiesSeed: Study[] = [
  ...patientSamples,
  {
    id: "IMG-DEMO-REV2",
    patientId: "78451236",
    category: "imaging",
    date: dateKey(new Date()),
    status: "PENDIENTE_VALIDACION",
    title: "Radiografía de tórax · control",
    revision: 2,
    previous: "La primera imagen presentaba artefactos de movimiento.",
    images: initialResults.find((s) => s.category === "imaging")?.images,
  },
]

import { type AuditEvent, type UserAccount } from "./mockStore"

type Props = {
  studies: Study[]
  update: (s: Study) => void
  technical: boolean
  category: ResultCategory
  currentUser?: UserAccount | null
  onAddAuditEvent?: (event: Omit<AuditEvent, "id" | "timestampUtc">) => void
}

export default function Clinical({
  studies,
  update,
  technical,
  category,
  currentUser,
  onAddAuditEvent,
}: Props) {
  const [selected, select] = useState("")

  const [decision, decide] = useState<"approve" | "reject" | "">("")

  const [reason, setReason] = useState("")

  const [page, setPage] = useState(0)

  const [message, tell] = useState("")

  const [creating, create] = useState(false)

  // Technical intake states (004 HU05 / US1)
  const [searchDni, setSearchDni] = useState("78451236")
  const [patientDniError, setPatientDniError] = useState("")
  const [examCode, setExamCode] = useState("EXA-2026-0812")
  const [orderCode, setOrderCode] = useState("ORD-2026-4412")
  const [simulatedNetworkError, setSimulatedNetworkError] = useState(false)

  // Medical signing states (005 US2 / P07)
  const [signRatified, setSignRatified] = useState(false)
  const [signPin, setSignPin] = useState("1234")

  const queue = studies
    .filter(
      (s) =>
        s.category === category &&
        s.status !== "PUBLICADO" &&
        s.status !== "VALIDADO" &&
        (technical || !s.rejected),
    )

    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))

  const active = queue.find((s) => s.id === selected)

  const pageIndex = Math.min(page, Math.max(0, Math.ceil(queue.length / 5) - 1))

  function open(id: string) {
    select(id)
    decide("")
    create(false)
    setReason("")
    tell("")
  }

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()

    if (currentUser) {
      const auth = canPerformClinicalAction(currentUser, category, "intake")
      if (!auth.authorized) {
        return tell(auth.reason ?? "Acceso denegado: No posee permisos de carga técnica.")
      }
    }

    if (simulatedNetworkError) {
      return tell("Error simulado de red / MinIO (HTTP 500): Falló la transferencia. Presiona 'Reintentar subida' para enviar sin duplicar el registro (SDD 004, US1).")
    }

    const data = new FormData(e.currentTarget)

    const pdf = data.get("pdf") as File

    const photos = (data.getAll("photos") as File[]).filter((f) => f.size)

    if (
      pdf.type !== "application/pdf" ||
      pdf.size > 10 * 1024 * 1024 ||
      !pdf.size
    )
      return tell("Selecciona un PDF de hasta 10 MB.")

    if (
      photos.length > 3 ||
      photos.some(
        (f) =>
          !["image/jpeg", "image/png"].includes(f.type) ||
          f.size > 5 * 1024 * 1024,
      )
    )
      return tell(
        "Puedes adjuntar hasta tres imágenes JPG o PNG de hasta 5 MB cada una.",
      )

    // SDD 004 US2: Exigir de 1 a 3 placas representativas en el alta radiológica
    if (
      category === "imaging" &&
      photos.length === 0 &&
      !active?.images?.length &&
      !active?.photos?.length
    ) {
      return tell("En el alta radiológica es obligatorio adjuntar de 1 a 3 placas representativas válidas (SDD 004, US2).")
    }

    const targetPatientId = active?.patientId ?? searchDni.trim()
    const patientRecord = persons.find((p) => p.id === targetPatientId)
    if (!patientRecord) {
      setPatientDniError(`Paciente con DNI ${targetPatientId} no registrado en el padrón institucional.`)
      return tell("Verifique el DNI del paciente antes de continuar.")
    }

    const title = String(data.get("title") ?? "").trim()

    if (!title) return tell("Indica el nombre del estudio.")

    const id = active?.id ?? crypto.randomUUID()

    // Conservar placas anteriores si solo se corrige el PDF (SDD 004 / Hallazgo 6)
    const { retainedPhotos, images } = retainRadiologyAssets(active, photos, id)

    update({
      id,
      patientId: targetPatientId,
      category,
      date: dateKey(new Date()),
      title: `${title} (${examCode})`,
      revision: (active?.revision ?? 0) + 1,
      history: active
        ? [
            ...(active.history ?? []),
            {
              revision: active.revision,
              reason: active.rejected,
              pdf: active.pdf,
              photos: active.photos,
            },
          ]
        : [],
      previous: active?.rejected ?? active?.previous,
      status: "PENDIENTE_VALIDACION",
      pdf,
      photos: retainedPhotos,
      images,
    })

    open("")
    tell("Estudio y material diagnóstico enviados exitosamente a la bandeja médica.")
  }

  function finish() {
    if (!active || !decision) return

    if (currentUser) {
      const auth = canPerformClinicalAction(currentUser, category, "validate")
      if (!auth.authorized) {
        return tell(auth.reason ?? "Acceso denegado: No posee facultades para firmar o devolver estudios médicos.")
      }
    }
    if (technical) {
      return tell("Acceso denegado: El personal técnico no posee facultades para firmar, publicar ni devolver estudios médicos (SDD 005).")
    }

    if (decision === "reject" && reason.trim().length < 10)
      return tell("Describe el motivo de devolución con al menos 10 caracteres obligatorios.")

    if (decision === "approve") {
      if (!signRatified) {
        return tell("Debes ratificar el informe médico bajo fe facultativa antes de estampar la firma.")
      }
      if (signPin !== "1234") {
        return tell("Clave / PIN de firma médica digital no válido (PIN de prueba: 1234).")
      }
    }

    update(
      decision === "reject"
        ? { ...active, rejected: reason.trim() }
        : {
            ...active,
            status: "VALIDADO",
            details: {
              testType: active.title,
              area: category === "imaging" ? "Radiología" : "Laboratorio",
              signer: signers[category].signer,
              signerCmp: `${signers[category].signerCmp} · ${signers[category].signerRne}`,
              fileSize: active.pdf
                ? (active.pdf.size / 1024).toFixed(0) + " KB"
                : "Informe firmado",
            },
          },
    )

    if (decision === "approve") {
      onAddAuditEvent?.({
        userId: category === "imaging" ? "PER-0002" : "PER-0001",
        userName: signers[category].signer,
        userRole: "Profesional validador",
        action: "SIGN_REPORT",
        resourceType: "diagnostic_result",
        resourceId: active.id,
        outcome: "EXITO",
        ipOrigin: category === "imaging" ? "192.168.10.18" : "192.168.10.12",
        details: `Firma digital médica estampada por ${signers[category].signer} (${signers[category].signerCmp}, ${signers[category].signerRne}) sobre informe ${active.id}. Estado: VALIDADO.`,
      })
    } else {
      onAddAuditEvent?.({
        userId: category === "imaging" ? "PER-0002" : "PER-0001",
        userName: signers[category].signer,
        userRole: "Profesional validador",
        action: "REJECT_REPORT",
        resourceType: "diagnostic_result",
        resourceId: active.id,
        outcome: "EXITO",
        ipOrigin: category === "imaging" ? "192.168.10.18" : "192.168.10.12",
        details: `Devolución de informe ${active.id} al servicio técnico con motivo: "${reason.trim()}". Estado: RECHAZADO.`,
      })
    }

    open("")
    tell(
      decision === "reject"
        ? "Devuelto al servicio de origen para rectificación (estado RECHAZADO). Registrado en auditoría."
        : "Estudio firmado digitalmente (estado VALIDADO). Habilitado para entrega al paciente. Registrado en auditoría.",
    )
  }

  if (currentUser) {
    const authCheck = canPerformClinicalAction(
      currentUser,
      category,
      technical ? "intake" : "validate",
    )
    if (!authCheck.authorized) {
      return (
        <section className="work">
          <div className="p-8 text-center bg-red-50 border border-red-200 rounded-xl m-6">
            <h2 className="text-lg font-bold text-red-800">Acceso clínico denegado</h2>
            <p className="mt-2 text-sm text-red-700">{authCheck.reason}</p>
          </div>
        </section>
      )
    }
  }

  return (
    <section className="work">
      <header>
        <small>
          {technical ? "Servicio técnico" : "Validación médica"} ·{" "}
          {category === "imaging" ? "Radiología" : "Laboratorio"}
        </small>
        <h1>{technical ? "Carga de estudios" : "Estudios por validar"}</h1>
        <p>
          {technical
            ? "Carga el informe preparado por el servicio y sus adjuntos para revisión médica."
            : "Revisa el informe y sus adjuntos antes de firmar y autorizar su entrega al paciente."}
        </p>
      </header>
      {message && (
        <p role="status" className="notice">
          {message}
        </p>
      )}
      <div className="clinical-grid">
        <aside className="sheet">
          <h2>
            {technical ? "Estudios en curso" : "Bandeja de pendientes"} ·{" "}
            {queue.length}
          </h2>
          {technical && (
            <button
              onClick={() => {
                open("")
                create(true)
              }}
            >
              Nuevo estudio
            </button>
          )}
          {queue.slice(pageIndex * 5, pageIndex * 5 + 5).map((s) => (
            <button
              key={s.id}
              className="queue-item"
              aria-pressed={active?.id === s.id}
              onClick={() => open(s.id)}
            >
              <strong>{s.title}</strong>
              <span>
                {persons.find((p) => p.id === s.patientId)?.name} · {s.date}
              </span>
              <small>
                {s.rejected
                  ? "Devuelto para corrección"
                  : s.previous
                    ? "Corregido · versión " + s.revision
                    : "Pendiente de validación"}
              </small>
            </button>
          ))}
          {!queue.length && <p>No hay estudios pendientes.</p>}
          {queue.length > 5 && (
            <div className="actions">
              <button
                disabled={!pageIndex}
                onClick={() => setPage(pageIndex - 1)}
              >
                Anterior
              </button>
              <button
                disabled={(pageIndex + 1) * 5 >= queue.length}
                onClick={() => setPage(pageIndex + 1)}
              >
                Siguiente
              </button>
            </div>
          )}
        </aside>
        <article className="sheet">
          {technical && (creating || active) ? (
            <form key={active?.id ?? "new"} onSubmit={submit} className="space-y-4">
              <h2>{active ? "Rectificar informe diagnóstico" : "Nuevo informe preparado"}</h2>
              {active?.rejected && (
                <div className="notice">
                  <strong>Observación para corregir</strong>
                  <p>{active.rejected}</p>
                  <p>El servicio determina la corrección necesaria y si corresponde realizar una nueva toma asistencial.</p>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label>
                  DNI del Paciente (Búsqueda en Padrón)
                  <div className="flex gap-2 mt-1">
                    <input
                      required
                      value={searchDni}
                      onChange={(e) => {
                        setSearchDni(e.target.value)
                        setPatientDniError("")
                      }}
                      disabled={!!active}
                      maxLength={8}
                      className="field-control"
                      placeholder="DNI (8 dígitos)"
                    />
                    {!active && (
                      <button
                        type="button"
                        onClick={() => {
                          const p = persons.find((item) => item.id === searchDni.trim())
                          if (p) {
                            setPatientDniError("")
                            tell(`Paciente verificado: ${p.name}`)
                          } else {
                            setPatientDniError(`DNI ${searchDni} no figura en el padrón institucional.`)
                          }
                        }}
                        className="text-xs px-2.5 py-1 border border-[#088395] text-[#088395] rounded hover:bg-[#088395]/10 whitespace-nowrap"
                      >
                        Verificar
                      </button>
                    )}
                  </div>
                  {patientDniError && <p className="text-xs text-red-600 mt-1">{patientDniError}</p>}
                </label>

                <label>
                  Paciente identificado
                  <input
                    disabled
                    value={persons.find((p) => p.id === (active?.patientId ?? searchDni.trim()))?.name ?? "No verificado"}
                    className="field-control mt-1 bg-gray-50 text-gray-700"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label>
                  Código de Examen
                  <input
                    required
                    value={examCode}
                    onChange={(e) => setExamCode(e.target.value)}
                    className="field-control mt-1 font-mono"
                    placeholder="Ej. EXA-2026-0812"
                  />
                </label>
                <label>
                  Orden / Solicitud Médica
                  <input
                    required
                    value={orderCode}
                    onChange={(e) => setOrderCode(e.target.value)}
                    className="field-control mt-1 font-mono"
                    placeholder="Ej. ORD-2026-4412"
                  />
                </label>
              </div>

              <label>
                Nombre del estudio / procedimiento
                <input required name="title" defaultValue={active?.title} className="field-control mt-1" />
              </label>

              <label>
                Informe PDF oficial preparado · máximo 10 MB
                <input
                  required
                  type="file"
                  name="pdf"
                  accept="application/pdf"
                  className="field-control mt-1"
                />
              </label>

              {category === "imaging" && (
                <label>
                  Placas radiográficas representativas (Obligatorio 1 a 3 JPG/PNG)
                  <input
                    type="file"
                    name="photos"
                    accept="image/jpeg,image/png"
                    multiple
                    className="field-control mt-1"
                  />
                  <small className="text-[11px] text-[#64748B] block mt-1">
                    SDD 004 US2: Requiere entre 1 y 3 placas para lectura diagnóstica en visor Canvas.
                  </small>
                </label>
              )}

              <div className="rounded-lg border border-dashed border-[#F4A261] bg-[#FDF0E6]/40 p-3 text-xs">
                <label className="flex items-center gap-2 cursor-pointer font-medium text-[#8A4A16]">
                  <input
                    type="checkbox"
                    checked={simulatedNetworkError}
                    onChange={(e) => setSimulatedNetworkError(e.target.checked)}
                  />
                  Simular fallo de transferencia (HTTP 500 / MinIO) para verificar reintento sin duplicidad (SDD 004, US1)
                </label>
              </div>

              <button className="solid w-full">
                {active ? "Reenviar material rectificado a revisión médica" : "Enviar estudio a validación médica"}
              </button>
            </form>
          ) : active ? (
            <>
              <small>
                Versión {active.revision} · {active.date}
              </small>
              <h2>{active.title}</h2>
              <p>{persons.find((p) => p.id === active.patientId)?.name}</p>
              {active.previous && (
                <p className="notice">
                  Versión corregida. Observación previa:{" "}
                  {active.previous}
                </p>
              )}
              {active.pdf ? (
                <FilePreview file={active.pdf} />
              ) : (
                <div className="report-sample">
                  <small>Informe de demostración</small>
                  <h3>{active.title}</h3>
                  <p>Muestra ficticia para el recorrido de revisión médica.</p>
                </div>
              )}
              {!active.photos?.length &&
                active.images?.map((im) => (
                  <SamplePlate key={im.id} image={im} />
                ))}
              {active.photos?.map((f, i) => <FilePreview key={i} file={f} />)}
              <div className="bg-[#F8FAFC] border border-[#E2E8F0] p-3 rounded-lg text-xs mt-3">
                <span className="text-[#64748B] block font-semibold uppercase tracking-wider text-[10px]">
                  Profesional facultativo asignado:
                </span>
                <strong className="text-sm text-[#0F172A]">{signers[category].signer}</strong>
                <span className="block font-mono text-xs text-[#088395] mt-0.5">
                  {signers[category].signerCmp} · {signers[category].signerRne} ({signers[category].role})
                </span>
              </div>

              {!decision ? (
                <div className="actions mt-4">
                  <button className="solid" onClick={() => decide("approve")}>
                    Firmar y validar informe (VALIDADO)
                  </button>
                  <button onClick={() => decide("reject")}>
                    Devolver para corrección (RECHAZADO)
                  </button>
                </div>
              ) : (
                <div className="notice mt-4">
                  <strong>
                    {decision === "approve"
                      ? "Firma Digital Facultativa y Validación de Informe"
                      : "Devolver el informe al servicio de origen para rectificación"}
                  </strong>
                  <p>
                    {decision === "approve"
                      ? "Al estampar la firma digital, el informe pasa al estado VALIDADO y queda inmediatamente habilitado para la consulta y descarga por el paciente o su representante autorizado."
                      : "Describe la incidencia técnica o de calidad que impide autorizar el informe. El servicio revisará la observación y reenviará el material corregido."}
                  </p>

                  {decision === "approve" && (
                    <div className="bg-white p-3.5 rounded-lg border border-[#00A896]/40 space-y-3 my-3">
                      <label className="flex items-start gap-2.5 text-xs font-semibold text-[#0F172A] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={signRatified}
                          onChange={(e) => setSignRatified(e.target.checked)}
                          className="mt-0.5"
                        />
                        <span>
                          Ratifico bajo fe facultativa y fe médica la exactitud clínica del informe diagnóstico
                          y la conformidad de los adjuntos visuales.
                        </span>
                      </label>

                      <div>
                        <label className="block text-xs font-semibold text-[#0F172A]">
                          PIN de firma médica digital (4 dígitos):
                          <input
                            type="password"
                            maxLength={4}
                            value={signPin}
                            onChange={(e) => setSignPin(e.target.value)}
                            className="field-control mt-1 max-w-[140px] text-center font-mono tracking-widest text-sm"
                            placeholder="••••"
                          />
                        </label>
                        <span className="text-[11px] text-[#64748B] block mt-1">
                          Demostración institucional: PIN <strong>1234</strong>
                        </span>
                      </div>
                    </div>
                  )}

                  {decision === "reject" && (
                    <label className="block mt-2">
                      Observación para el servicio · mínimo 10 caracteres obligatorios
                      <textarea
                        required
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        placeholder="Detalle la inconsistencia detectada para que el servicio efectúe la corrección..."
                        className="field-control mt-1"
                        rows={3}
                      />
                    </label>
                  )}

                  <div className="actions mt-3">
                    <button onClick={() => decide("")}>Volver</button>
                    <button className="solid" onClick={finish}>
                      {decision === "approve"
                        ? "Estampar firma y publicar"
                        : "Confirmar devolución"}
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <p>
              {technical
                ? "Selecciona un estudio o registra uno nuevo."
                : "Selecciona un estudio para revisar su informe."}
            </p>
          )}
        </article>
      </div>
    </section>
  )
}

function FilePreview({ file }: { file: File }) {
  const [url, setUrl] = useState("")

  useEffect(() => {
    const next = URL.createObjectURL(file)
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [file])

  if (!url) return null

  return file.type === "application/pdf" ? (
    <object
      className="report-preview"
      data={url}
      type={file.type}
      aria-label={file.name}
    >
      <a href={url} target="_blank" rel="noreferrer">
        Abrir {file.name}
      </a>
    </object>
  ) : (
    <img className="plate-preview" src={url} alt={file.name} />
  )
}

import { createSimulatedXray } from "./simulatedXray"

function SamplePlate({
  image,
}: {
  image: NonNullable<DiagnosticResult["images"]>[number]
}) {
  const [src, setSrc] = useState("")

  useEffect(
    () => setSrc(createSimulatedXray(image.view).toDataURL()),
    [image.view],
  )

  return (
    <figure>
      {src && <img className="plate-preview" src={src} alt={image.label} />}
      <figcaption>{image.label} · demostración</figcaption>
    </figure>
  )
}
