import { useEffect, useRef, useState } from "react"
import {
  type AuditAction,
  type AuditOutcome,
  type AuditEvent,
  initialUnifiedAuditEvents as initialAuditEvents,
} from "./mockStore"

export type { AuditAction, AuditOutcome, AuditEvent }
export { initialAuditEvents }

type AuditLogProps = {
  events?: AuditEvent[]
  onAddAuditEvent?: (event: Omit<AuditEvent, "id" | "timestampUtc">) => void
}

const PAGE_SIZE = 6

export default function AuditLog({
  events: propEvents,
  onAddAuditEvent,
}: AuditLogProps = {}) {
  const [localEvents] = useState<AuditEvent[]>(initialAuditEvents)
  const events = propEvents ?? localEvents

  const [filterUser, setFilterUser] = useState("")
  const [filterAction, setFilterAction] = useState<string>("ALL")
  const [filterOutcome, setFilterOutcome] = useState<string>("ALL")
  const [page, setPage] = useState(0)
  const [selectedEvent, setSelectedEvent] = useState<AuditEvent | null>(null)

  const queriedRef = useRef(false)

  // Log AUDIT_QUERY once on component mount without infinite loop
  useEffect(() => {
    if (!queriedRef.current && onAddAuditEvent) {
      queriedRef.current = true
      onAddAuditEvent({
        userId: "PER-0007",
        userName: "Lic. Patricia Ramos",
        userRole: "Auditor autorizado",
        action: "AUDIT_QUERY",
        resourceType: "audit_events",
        resourceId: "ALL",
        outcome: "EXITO",
        ipOrigin: "192.168.10.45",
        details: "Acceso y consulta a la bitácora de auditoría forense del sistema.",
      })
    }
  }, [onAddAuditEvent])

  const filteredEvents = events.filter((ev) => {
    const matchesUser =
      ev.userName.toLowerCase().includes(filterUser.toLowerCase()) ||
      ev.userId.toLowerCase().includes(filterUser.toLowerCase())
    const matchesAction = filterAction === "ALL" || ev.action === filterAction
    const matchesOutcome = filterOutcome === "ALL" || ev.outcome === filterOutcome
    return matchesUser && matchesAction && matchesOutcome
  })

  const totalPages = Math.max(1, Math.ceil(filteredEvents.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages - 1)
  const pagedEvents = filteredEvents.slice(
    currentPage * PAGE_SIZE,
    currentPage * PAGE_SIZE + PAGE_SIZE,
  )

  return (
    <main className="work">
      <header>
        <small>Portal Asistencial y Administrativo · Trazabilidad Forense</small>
        <h1>Bitácora de Auditoría de Accesos y Acciones Sensibles</h1>
        <p>
          Registro de eventos sensibles conforme a la Ley N° 29733, ADR-011 y SDD 001 (US4).
          Solo lectura; ningún usuario ni administrador puede alterar o eliminar eventos.
        </p>
      </header>

      {/* Security alert: explicitly identified as simulated in-memory log */}
      <div className="notice my-4">
        <strong>Trazabilidad forense (demostración en memoria)</strong>
        <p>
          Simulación en memoria de bitácora forense para fines de demostración visual. Esta vista refleja las
          operaciones sensibles ejecutadas en la sesión activa (no constituye almacenamiento SQL inmutable ni IP pericial en esta etapa).
        </p>
      </div>

      {/* Filter panel */}
      <section className="sheet">
        <h2 className="text-base font-semibold text-[#0F172A] mb-3">
          Filtros de auditoría forense
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <label>
            Usuario / DNI / Código
            <input
              type="search"
              placeholder="Ej. PER-0001, Rosa, 45872163..."
              value={filterUser}
              onChange={(e) => {
                setFilterUser(e.target.value)
                setPage(0)
              }}
              className="field-control"
            />
          </label>
          <label>
            Tipo de acción sensible
            <select
              value={filterAction}
              onChange={(e) => {
                setFilterAction(e.target.value)
                setPage(0)
              }}
              className="field-control"
            >
              <option value="ALL">Todas las acciones</option>
              <option value="LOGIN_SUCCESS">Inicio de sesión exitoso</option>
              <option value="LOGIN_FAILED">Intento fallido de acceso</option>
              <option value="ACCOUNT_LOCKED">Bloqueo de cuenta</option>
              <option value="RESET_PASSWORD">Restablecimiento de contraseña</option>
              <option value="ACCESS_CLINICAL_DATA">Consulta de datos clínicos</option>
              <option value="SIGN_REPORT">Firma digital de informe</option>
              <option value="REJECT_REPORT">Devolución de informe</option>
              <option value="CHANGE_ROLE">Modificación de rol</option>
              <option value="CHANGE_STATUS">Modificación de estado de cuenta</option>
              <option value="REVOKE_SESSION">Revocación de sesión</option>
              <option value="CREATE_ACCOUNT">Creación de cuenta</option>
              <option value="REPRESENTATION_APPROVED">Aprobación de representación</option>
              <option value="REPRESENTATION_REJECTED">Rechazo de representación</option>
              <option value="REPRESENTATION_REVOKED">Revocación de representación</option>
              <option value="UNAUTHORIZED_ATTEMPT">Acceso no autorizado denegado</option>
              <option value="AUDIT_QUERY">Consulta a la auditoría</option>
            </select>
          </label>
          <label>
            Resultado de la operación
            <select
              value={filterOutcome}
              onChange={(e) => {
                setFilterOutcome(e.target.value)
                setPage(0)
              }}
              className="field-control"
            >
              <option value="ALL">Todos los resultados</option>
              <option value="EXITO">Éxito</option>
              <option value="DENEGADO">Denegado</option>
            </select>
          </label>
        </div>
      </section>

      {/* Audit table */}
      <section className="sheet mt-6 overflow-x-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-[#0F172A]">
            Eventos auditados ({filteredEvents.length} registros en memoria)
          </h2>
          <span className="text-xs text-[#64748B]">
            Página {currentPage + 1} de {totalPages}
          </span>
        </div>

        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-[#E2E8F0] text-[#64748B] text-xs uppercase tracking-wider">
              <th className="py-3 px-3">Fecha y Hora (UTC)</th>
              <th className="py-3 px-3">Usuario Responsable</th>
              <th className="py-3 px-3">Acción</th>
              <th className="py-3 px-3">Recurso</th>
              <th className="py-3 px-3">Resultado</th>
              <th className="py-3 px-3">IP Origen</th>
              <th className="py-3 px-3 text-right">Detalle</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {pagedEvents.map((ev) => (
              <tr key={ev.id} className="hover:bg-black/[0.02]">
                <td className="py-3 px-3 font-mono text-xs whitespace-nowrap">
                  {ev.timestampUtc}
                </td>
                <td className="py-3 px-3">
                  <div className="font-semibold text-[#0F172A]">{ev.userName}</div>
                  <div className="text-xs font-mono text-[#64748B]">
                    {ev.userId} ({ev.userRole})
                  </div>
                </td>
                <td className="py-3 px-3">
                  <span className="font-mono text-xs font-semibold text-[#0A4D68]">
                    {ev.action}
                  </span>
                </td>
                <td className="py-3 px-3 text-xs">
                  <span className="text-[#64748B]">{ev.resourceType}: </span>
                  <span className="font-mono font-medium">{ev.resourceId}</span>
                </td>
                <td className="py-3 px-3">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${
                      ev.outcome === "EXITO"
                        ? "bg-[#00A896]/15 text-[#007A6E]"
                        : "bg-[#E76F51]/20 text-[#B83A1B]"
                    }`}
                  >
                    {ev.outcome}
                  </span>
                </td>
                <td className="py-3 px-3 font-mono text-xs text-[#64748B]">{ev.ipOrigin}</td>
                <td className="py-3 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => setSelectedEvent(ev)}
                    className="text-xs px-2.5 py-1 border border-[#088395] text-[#088395] rounded hover:bg-[#088395]/10"
                  >
                    Ver forense
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Pagination buttons */}
        <div className="flex items-center justify-between mt-5 pt-3 border-t border-[#E2E8F0]">
          <button
            type="button"
            disabled={currentPage === 0}
            onClick={() => setPage(currentPage - 1)}
            className="text-xs px-3 py-1.5 border border-[#CBD5E1] rounded disabled:opacity-40"
          >
            ← Anterior
          </button>
          <span className="text-xs text-[#64748B]">
            Registros {currentPage * PAGE_SIZE + 1}–
            {Math.min((currentPage + 1) * PAGE_SIZE, filteredEvents.length)} de{" "}
            {filteredEvents.length}
          </span>
          <button
            type="button"
            disabled={currentPage >= totalPages - 1}
            onClick={() => setPage(currentPage + 1)}
            className="text-xs px-3 py-1.5 border border-[#CBD5E1] rounded disabled:opacity-40"
          >
            Siguiente →
          </button>
        </div>
      </section>

      {/* Forensic detail modal */}
      {selectedEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <header className="border-b border-[#E2E8F0] pb-3 flex justify-between items-start">
              <div>
                <small className="text-xs uppercase tracking-wider text-[#088395] font-semibold">
                  Registro Forense #{selectedEvent.id}
                </small>
                <h3 className="text-lg font-bold text-[#0F172A] mt-0.5">
                  Evento de Auditoría: {selectedEvent.action}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEvent(null)}
                className="text-gray-400 hover:text-gray-700 text-lg font-bold"
              >
                ✕
              </button>
            </header>

            <dl className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <dt className="text-[#64748B] font-semibold">Timestamp UTC</dt>
                <dd className="font-mono mt-0.5">{selectedEvent.timestampUtc}</dd>
              </div>
              <div>
                <dt className="text-[#64748B] font-semibold">IP de Origen</dt>
                <dd className="font-mono mt-0.5">{selectedEvent.ipOrigin}</dd>
              </div>
              <div>
                <dt className="text-[#64748B] font-semibold">Usuario Responsable</dt>
                <dd className="font-medium mt-0.5">
                  {selectedEvent.userName} ({selectedEvent.userId})
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B] font-semibold">Rol Declarado</dt>
                <dd className="font-medium mt-0.5">{selectedEvent.userRole}</dd>
              </div>
              <div>
                <dt className="text-[#64748B] font-semibold">Recurso Afectado</dt>
                <dd className="font-mono mt-0.5">
                  {selectedEvent.resourceType} / {selectedEvent.resourceId}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B] font-semibold">Resultado de Acceso</dt>
                <dd
                  className={`font-semibold mt-0.5 ${
                    selectedEvent.outcome === "EXITO" ? "text-[#007A6E]" : "text-[#B83A1B]"
                  }`}
                >
                  {selectedEvent.outcome}
                </dd>
              </div>
            </dl>

            <div className="bg-[#F8FAFC] border border-[#E2E8F0] p-3 rounded-lg text-xs">
              <strong className="text-[#0F172A] block mb-1">Descripción técnica del evento:</strong>
              <p className="text-[#334155]">{selectedEvent.details}</p>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setSelectedEvent(null)}
                className="solid text-xs px-4 py-2"
              >
                Cerrar detalle
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}
