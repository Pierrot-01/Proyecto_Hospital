import { ReactNode, useEffect, useState } from "react"
import PatientTopbar, { type PatientSection } from "./PatientTopbar"
import { type DiagnosticResult, type ResultCategory } from "./results"

export type ResultsPatient = {
  id: string
  name: string
  initials: string
  detail: string
}

// SDD 006 · US2: presigned links expire after 900 seconds.
const LINK_TTL_SECONDS = 900

const fullDate = new Intl.DateTimeFormat("es-PE", {
  day: "2-digit",
  month: "short",
  year: "numeric",
})

function formatDate(value: string) {
  const [year, month, day] = value.split("-").map(Number)
  return fullDate.format(new Date(year, month - 1, day)).replace(".", "")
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

const DownloadIcon = () => (
  <Svg>
    <path d="M12 3.5v11m-4.5-4.5 4.5 4.5 4.5-4.5M5 20.5h14" />
  </Svg>
)

const ScanIcon = () => (
  <Svg>
    <path d="M8 3.5H5.5a2 2 0 0 0-2 2V8M16 3.5h2.5a2 2 0 0 1 2 2V8M8 20.5H5.5a2 2 0 0 1-2-2V16M16 20.5h2.5a2 2 0 0 0 2-2V16" />
    <circle cx="12" cy="12" r="3.5" />
  </Svg>
)

const ClockIcon = () => (
  <Svg className="size-4">
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" />
  </Svg>
)

const ShieldIcon = () => (
  <Svg className="size-5">
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
    <path d="m9 12 2 2 4-4" />
  </Svg>
)

const ChevronIcon = () => (
  <Svg className="size-5">
    <path d="m7 9.5 5 5 5-5" />
  </Svg>
)

type DownloadLink = {
  resultId: string
  testType: string
  expiresAt: number
}

function useCountdown(expiresAt?: number) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!expiresAt) return
    setNow(Date.now())
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [expiresAt])
  return expiresAt ? Math.max(0, Math.ceil((expiresAt - now) / 1000)) : 0
}

function formatSeconds(seconds: number) {
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`
}

export default function Results({
  patients,
  initialPatientId,
  initialTab = "laboratory",
  results,
  excludedNotice,
  onOpenViewer,
  onNavigate,
  onLogout,
  onAddAuditEvent,
}: {
  patients: ResultsPatient[]
  initialPatientId: string
  initialTab?: ResultCategory
  results: DiagnosticResult[]
  onOpenViewer: (resultId: string, patientId: string) => void
  excludedNotice?: string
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
  const [patientId, setPatientId] = useState(initialPatientId)
  const [tab, setTab] = useState<ResultCategory>(initialTab)
  const [generating, setGenerating] = useState<string | null>(null)
  const [link, setLink] = useState<DownloadLink | null>(null)
  const remaining = useCountdown(link?.expiresAt)

  useEffect(() => {
    if (!patients.some((p) => p.id === patientId)) {
      setPatientId(patients[0]?.id ?? "")
    }
  }, [patients, patientId])

  const patient = patients.find((item) => item.id === patientId) ?? patients[0]
  const isRepresentative = patient ? patient.detail !== "Titular" : false
  const patientResults = patient
    ? results
        .filter((item) => item.patientId === patient.id)
        .sort((a, b) => b.date.localeCompare(a.date))
    : []
  const visible = patientResults.filter((item) => item.category === tab)
  const counts = {
    laboratory: patientResults.filter((item) => item.category === "laboratory")
      .length,
    imaging: patientResults.filter((item) => item.category === "imaging")
      .length,
  }

  useEffect(() => {
    setLink(null)
  }, [patientId])

  async function requestDownload(result: DiagnosticResult) {
    if (patient.id !== "45872163" && !patients.some((p) => p.id === patient.id)) return
    if ((result.status !== "PUBLICADO" && result.status !== "VALIDADO") || !result.details) return
    setGenerating(result.id)
    // Simulates GET /api/v1/diagnostics/results/:id/download → { downloadUrl, expiresInSeconds: 900 }.
    await new Promise((resolve) => setTimeout(resolve, 600))
    setGenerating(null)
    setLink({
      resultId: result.id,
      testType: result.details.testType,
      expiresAt: Date.now() + LINK_TTL_SECONDS * 1000,
    })

    onAddAuditEvent?.({
      userId: patient.id,
      userName: patient.name,
      userRole: isRepresentative ? "Representante autorizado" : "Paciente",
      action: "ACCESS_CLINICAL_DATA",
      resourceType: "diagnostic_result",
      resourceId: result.id,
      outcome: "EXITO",
      ipOrigin: "200.48.12.89",
      details: `Descarga de informe médico ${result.id} (${result.details.testType}) generada mediante enlace seguro temporal.`,
    })
  }

  return (
    <div className="app-shell">
      <PatientTopbar
        active="results"
        onLogout={onLogout}
        onNavigate={onNavigate}
      />

      <main className="mx-auto max-w-[1312px] px-16 pb-10 pt-8">
        <div className="flex items-end justify-between gap-8">
          <div>
            <p className="text-sm font-semibold text-[#088395]">
              Resultados diagnósticos
            </p>
            <h1 className="mt-2 text-[32px] font-semibold leading-tight tracking-[-0.035em] text-[#0F172A]">
              Mis resultados
            </h1>
            <p className="mt-2 text-[15px] text-[#64748B]">
              Estudios validados por un médico y estudios en proceso.
            </p>
          </div>

          <div className="w-[400px]">
            <div className="patient-selector w-full">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#E6F3F5] text-sm font-bold text-[#0A4D68]">
                {patient.initials}
              </span>
              <div className="relative min-w-0 flex-1">
                <label
                  className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#64748B]"
                  htmlFor="results-patient"
                >
                  Paciente · {patient.detail}
                </label>
                <select
                  className="w-full appearance-none bg-transparent pr-8 text-[15px] font-semibold text-[#0F172A] outline-none"
                  id="results-patient"
                  onChange={(event) => setPatientId(event.target.value)}
                  value={patient.id}
                >
                  {patients.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
                <span className="pointer-events-none absolute bottom-0 right-0 text-[#64748B]">
                  <ChevronIcon />
                </span>
              </div>
            </div>
            {excludedNotice && (
              <p className="mt-2 text-[12px] leading-4 text-[#64748B]">
                {excludedNotice}
              </p>
            )}
          </div>
        </div>

        <div
          className={`access-context ${
            isRepresentative ? "" : "access-context--own"
          }`}
          role="note"
        >
          <span className="text-[#088395]">
            <ShieldIcon />
          </span>
          <p className="text-[13px] leading-5 text-[#334155]">
            {isRepresentative ? (
              <>
                <span className="font-semibold text-[#0F172A]">
                  Consultando los resultados de {patient.name}
                </span>{" "}
                como representante. Titular de la cuenta: Rosa Elena Quispe
                Huamán. El acceso queda registrado.
              </>
            ) : (
              <>
                <span className="font-semibold text-[#0F172A]">
                  Consultando tus propios resultados.
                </span>{" "}
                Titular de la cuenta: Rosa Elena Quispe Huamán. El acceso queda
                registrado.
              </>
            )}
          </p>
        </div>

        <div
          aria-label="Área del estudio"
          className="tab-switch mt-6"
          role="tablist"
          style={{ ["--tab-index" as string]: tab === "laboratory" ? 0 : 1 }}
        >
          <span aria-hidden="true" className="tab-switch__pill" />
          {([
            ["laboratory", "Laboratorio", counts.laboratory],
            ["imaging", "Imágenes", counts.imaging],
          ] as const).map(([id, label, count]) => (
            <button
              aria-controls="results-panel"
              aria-selected={tab === id}
              className={`tab-switch__tab ${
                tab === id ? "tab-switch__tab--active" : ""
              }`}
              id={`results-tab-${id}`}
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
          {link && (
            <div
              className={`download-notice ${
                remaining === 0 ? "download-notice--expired" : ""
              }`}
              role="status"
            >
              <span className="download-notice__icon">
                {remaining === 0 ? <ClockIcon /> : <DownloadIcon />}
              </span>
              <p className="flex-1 text-[13px] leading-5">
                {remaining === 0 ? (
                  <>
                    <span className="font-semibold">
                      El enlace de {link.testType} expiró.
                    </span>{" "}
                    Solicita la descarga nuevamente.
                  </>
                ) : (
                  <>
                    <span className="font-semibold">
                      Descarga simulada de {link.testType}.
                    </span>{" "}
                    Se generó un enlace temporal y seguro para el informe PDF.
                    Vence en{" "}
                    <span className="font-mono font-semibold">
                      {formatSeconds(remaining)}
                    </span>
                    .
                  </>
                )}
              </p>
              <button
                aria-label="Cerrar aviso"
                className="grid size-8 shrink-0 place-items-center rounded-md text-lg leading-none transition hover:bg-black/5"
                onClick={() => setLink(null)}
                type="button"
              >
                ×
              </button>
            </div>
          )}
        </div>

        <section
          aria-labelledby={`results-tab-${tab}`}
          className="results-table mt-5"
          id="results-panel"
          role="tabpanel"
        >
          {visible.length > 0 ? (
            <table className="w-full">
              <caption className="sr-only">
                Resultados de{" "}
                {tab === "laboratory" ? "laboratorio" : "imágenes"} de{" "}
                {patient.name}, del más reciente al más antiguo
              </caption>
              <thead>
                <tr>
                  <th scope="col">Fecha del estudio</th>
                  <th scope="col">Tipo de prueba</th>
                  <th scope="col">Médico firmante (CMP)</th>
                  <th scope="col">Estado</th>
                  <th className="text-right" scope="col">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.map((result) =>
                  (result.status === "PUBLICADO" || result.status === "VALIDADO") && result.details ? (
                    <tr key={result.id}>
                      <td className="whitespace-nowrap font-medium">
                        {formatDate(result.date)}
                      </td>
                      <td>
                        <span className="block font-semibold text-[#0F172A]">
                          {result.details.testType}
                        </span>
                        <span className="mt-0.5 block text-[12px] text-[#64748B]">
                          {result.details.area}
                        </span>
                      </td>
                      <td>
                        <span className="block font-medium text-[#0F172A]">
                          {result.details.signer}
                        </span>
                        <span className="mt-0.5 block font-mono text-[12px] text-[#64748B]">
                          {result.details.signerCmp}
                        </span>
                      </td>
                      <td>
                        <span className="appointment-status appointment-status--programada">
                          <span className="appointment-status__dot" />
                          {result.status === "VALIDADO" ? "Validado" : "Publicado"}
                        </span>
                      </td>
                      <td className="text-right">
                        {result.images?.length ? (
                          <button
                            className="card-action card-action--primary mb-2 ml-auto inline-flex whitespace-nowrap px-4"
                            onClick={() => onOpenViewer(result.id, patient.id)}
                            type="button"
                          >
                            <ScanIcon />
                            Explorar placas en visor web
                          </button>
                        ) : null}
                        <button
                          aria-busy={generating === result.id}
                          className={`card-action ${result.images?.length ? "" : "card-action--primary"} ml-auto inline-flex whitespace-nowrap px-4`}
                          disabled={generating === result.id}
                          onClick={() => requestDownload(result)}
                          type="button"
                        >
                          {generating === result.id ? (
                            <span aria-hidden="true" className="spinner" />
                          ) : (
                            <DownloadIcon />
                          )}
                          {generating === result.id
                            ? "Generando enlace…"
                            : "Descargar informe PDF"}
                        </button>
                        <span className="mt-1 block text-[11px] text-[#64748B]">
                          PDF firmado · {result.details.fileSize}
                          {result.images?.length
                            ? ` · ${result.images.length} imágenes de demostración`
                            : ""}
                        </span>
                      </td>
                    </tr>
                  ) : (
                    <tr className="results-row--pending" key={result.id}>
                      <td className="whitespace-nowrap font-medium">
                        {formatDate(result.date)}
                      </td>
                      <td>
                        <span className="block font-semibold text-[#0F172A]">
                          {result.category === "laboratory"
                            ? "Estudio de laboratorio"
                            : "Estudio de imágenes"}
                        </span>
                        <span className="mt-0.5 block text-[12px] text-[#64748B]">
                          Los detalles se mostrarán al publicarse
                        </span>
                      </td>
                      <td className="text-[#94A3B8]">Pendiente de firma</td>
                      <td>
                        <span className="appointment-status appointment-status--cancelada_paciente">
                          <ClockIcon />
                          En proceso de validación médica
                        </span>
                      </td>
                      <td className="text-right text-[12px] leading-4 text-[#64748B]">
                        Disponible tras la
                        <br />
                        validación médica
                      </td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          ) : (
            <div className="empty-slots border-0 py-14">
              <p className="text-[15px] font-semibold text-[#0F172A]">
                {tab === "laboratory"
                  ? "No hay resultados de laboratorio"
                  : "No hay estudios de imágenes"}
              </p>
              <p className="mt-1 text-[13px] text-[#64748B]">
                Cuando un estudio de {patient.name.split(" ")[0]} se registre,
                aparecerá aquí.
              </p>
            </div>
          )}
        </section>
      </main>
    </div>
  )
}
