import { useState } from "react"
import { type Dependent } from "./Dependents"
import { type AuditEvent } from "./mockStore"
import { validateRepresentationInterval } from "./prototypeDomain"

type Props = {
  dependents: Dependent[]
  onDependentsChange: (deps: Dependent[]) => void
  reviewerName?: string
  reviewerCode?: string
  onAddAuditEvent?: (event: Omit<AuditEvent, "id" | "timestampUtc">) => void
}

export default function AdmissionReview({
  dependents,
  onDependentsChange,
  reviewerName = "Agente de Admisión",
  reviewerCode = "PER-0008",
  onAddAuditEvent,
}: Props) {
  const [selectedDni, setSelectedDni] = useState<string>("")
  const [decision, setDecision] = useState<"approve" | "reject" | "">("")
  const [constancia, setConstancia] = useState("")
  const [startsAt, setStartsAt] = useState(() => new Date().toISOString().slice(0, 10))
  const [endsAt, setEndsAt] = useState("")
  const [rejectReason, setRejectReason] = useState("")
  const [notice, setNotice] = useState("")

  const pendingList = dependents.filter((d) => d.status === "pending")
  const active = dependents.find((d) => d.dni === selectedDni)

  function handleApprove() {
    if (!active) return
    if (!constancia.trim()) {
      setNotice("Ingresa el número de constancia o documento probatorio verificado.")
      return
    }

    const intervalCheck = validateRepresentationInterval(startsAt, endsAt)
    if (!intervalCheck.valid) {
      setNotice(intervalCheck.error ?? "Intervalo de vigencia no válido.")
      return
    }

    const nextDeps = dependents.map((d) => {
      if (d.dni === active.dni) {
        return {
          ...d,
          status: "active" as const,
          linkedOn: new Date().toLocaleDateString("es-PE"),
          verification: {
            origin: "Verificación manual por Admisión" as const,
            reference: `Constancia Admisión: ${constancia.trim()} (Revisor: ${reviewerName})`,
            startsAt: intervalCheck.startsAtIso!,
            endsAt: intervalCheck.endsAtIso!,
            validUntil: endsAt.trim(),
          },
          pendingReason: undefined,
        }
      }
      return d
    })

    onDependentsChange(nextDeps)
    setSelectedDni("")
    setDecision("")
    setConstancia("")
    setEndsAt("")
    setNotice(
      `Representación para ${active.name} APROBADA y activada. Constancia registrada (${constancia.trim()}) con vigencia del ${intervalCheck.startsAtIso?.slice(0, 10)} al ${intervalCheck.endsAtIso?.slice(0, 10)}.`,
    )

    onAddAuditEvent?.({
      userId: reviewerCode,
      userName: reviewerName,
      userRole: "Agente de admisión",
      action: "REPRESENTATION_APPROVED",
      resourceType: "patient_representation",
      resourceId: active.dni,
      outcome: "EXITO",
      ipOrigin: "192.168.10.35",
      details: `Aprobación de representación para ${active.name} (DNI ${active.dni}). Constancia: ${constancia.trim()} por ${reviewerName}. Intervalo: ${intervalCheck.startsAtIso} a ${intervalCheck.endsAtIso}.`,
    })
  }

  function handleReject() {
    if (!active) return
    if (rejectReason.trim().length < 10) {
      setNotice("El motivo de rechazo debe contener al menos 10 caracteres explicativos.")
      return
    }

    const nextDeps = dependents.map((d) => {
      if (d.dni === active.dni) {
        return {
          ...d,
          status: "rejected" as const,
          rejectionReason: rejectReason.trim(),
        }
      }
      return d
    })

    onDependentsChange(nextDeps)
    setSelectedDni("")
    setDecision("")
    setRejectReason("")
    setNotice(`Representación para ${active.name} RECHAZADA. Motivo notificado al titular.`)

    onAddAuditEvent?.({
      userId: reviewerCode,
      userName: reviewerName,
      userRole: "Agente de admisión",
      action: "REPRESENTATION_REJECTED",
      resourceType: "patient_representation",
      resourceId: active.dni,
      outcome: "EXITO",
      ipOrigin: "192.168.10.35",
      details: `Rechazo de solicitud de representación para ${active.name} (DNI ${active.dni}). Motivo: ${rejectReason.trim()} por ${reviewerName}.`,
    })
  }

  return (
    <main className="work">
      <header>
        <small>Portal Asistencial y Administrativo · Admisión Hospitalaria</small>
        <h1>Bandeja de Verificación de Representación Familiar</h1>
        <p>
          Revisión excepcional de solicitudes de dependientes no resueltas automáticamente.
          El personal de Admisión evalúa la partida de nacimiento o resolución de tutela y registra constancia.
          Revisor activo: <strong>{reviewerName}</strong> ({reviewerCode}).
        </p>
      </header>

      {notice && (
        <p role="status" className="notice">
          {notice}
        </p>
      )}

      <div className="clinical-grid mt-6">
        {/* Pending list sidebar */}
        <aside className="sheet">
          <h2 className="text-base font-semibold text-[#0F172A] mb-3">
            Solicitudes pendientes ({pendingList.length})
          </h2>
          {pendingList.length === 0 ? (
            <p className="text-sm text-[#64748B]">No hay solicitudes pendientes de revisión manual.</p>
          ) : (
            <div className="space-y-2">
              {pendingList.map((dep) => (
                <button
                  key={dep.dni}
                  type="button"
                  onClick={() => {
                    setSelectedDni(dep.dni)
                    setDecision("")
                    setNotice("")
                  }}
                  className={`w-full text-left p-3 rounded-xl border transition-all ${
                    selectedDni === dep.dni
                      ? "border-[#088395] bg-[#E6F3F5] text-[#0A4D68]"
                      : "border-[#E2E8F0] hover:bg-slate-50 text-[#0F172A]"
                  }`}
                >
                  <div className="flex justify-between items-start">
                    <strong className="text-sm font-semibold block">{dep.name}</strong>
                    <span className="text-[10px] bg-amber-100 text-amber-800 font-bold px-2 py-0.5 rounded-full">
                      Pendiente
                    </span>
                  </div>
                  <div className="text-xs text-[#64748B] mt-1">
                    DNI: <span className="font-mono">{dep.dni}</span> · {dep.relationship}
                  </div>
                  <div className="text-[11px] text-[#0A4D68] mt-1 font-medium">
                    Alcances solicitados: {dep.scopes.join(", ")}
                  </div>
                </button>
              ))}
            </div>
          )}
        </aside>

        {/* Review panel */}
        <section className="sheet flex-1">
          {!active ? (
            <div className="text-center py-12 text-[#64748B]">
              <p className="text-base font-medium">Selecciona una solicitud pendiente para revisar</p>
              <p className="text-xs mt-1">
                Comprueba los documentos de filiación o tutela antes de aprobar o rechazar.
              </p>
            </div>
          ) : (
            <div>
              <div className="border-b border-[#E2E8F0] pb-4 mb-4">
                <span className="text-xs uppercase tracking-wider text-[#64748B] font-semibold">
                  Expediente de solicitud
                </span>
                <h2 className="text-xl font-bold text-[#0F172A] mt-1">{active.name}</h2>
                <div className="flex flex-wrap gap-4 text-xs text-[#475569] mt-2">
                  <span>
                    DNI Menor: <strong className="font-mono">{active.dni}</strong>
                  </span>
                  <span>
                    Parentesco: <strong>{active.relationship}</strong>
                  </span>
                  <span>
                    Fecha de solicitud: <strong>{active.linkedOn}</strong>
                  </span>
                </div>
              </div>

              {/* Reason for manual derivation */}
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 mb-6">
                <strong>Motivo de derivación a Admisión:</strong>
                <p className="mt-1">
                  {active.pendingReason === "identity-only"
                    ? "Coincidencia de identidad sin confirmación concluyente de filiación automática."
                    : active.pendingReason === "guardianship-review"
                      ? "El parentesco o tutela declarada requiere cotejo documental presencial/manual por Admisión."
                      : "La verificación automática no fue concluyente o el servicio externo no estuvo disponible."}
                </p>
              </div>

              {/* Scopes requested */}
              <div className="sheet mb-6 bg-[#F8FAFC]">
                <h3 className="text-xs font-bold text-[#0F172A] uppercase tracking-wider mb-2">
                  Facultades de representación solicitadas por el titular
                </h3>
                <ul className="text-xs space-y-1 text-[#334155]">
                  {active.scopes.map((sc) => (
                    <li key={sc} className="flex items-center gap-2">
                      <span className="text-[#00A896]">✓</span>
                      <span>
                        {sc === "appointments"
                          ? "Reserva y gestión de citas médicas"
                          : "Consulta y descarga de resultados de laboratorio e imágenes"}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Decision buttons */}
              {decision === "" && (
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => setDecision("approve")}
                    className="solid text-xs px-4 py-2"
                  >
                    Aprobar representación (Con constancia)
                  </button>
                  <button
                    type="button"
                    onClick={() => setDecision("reject")}
                    className="text-xs px-4 py-2 border border-[#E76F51] text-[#E76F51] rounded-lg hover:bg-[#E76F51]/10 font-semibold"
                  >
                    Rechazar solicitud
                  </button>
                </div>
              )}

              {/* Approval form */}
              {decision === "approve" && (
                <div className="border border-[#00A896]/30 bg-[#E6F3F5]/30 p-4 rounded-xl space-y-3">
                  <h3 className="text-sm font-bold text-[#007A6E]">
                    Aprobación de Vínculo de Representación
                  </h3>
                  <p className="text-xs text-[#334155]">
                    Ingresa el número de constancia o expediente documental revisado (ej. Partida de Nacimiento, Resolución Judicial de Tutela o Acta Notarial).
                  </p>
                  <div>
                    <label className="text-xs font-semibold text-[#0F172A] block mb-1">
                      N° de Constancia / Documento probatorio:
                    </label>
                    <input
                      type="text"
                      className="field-control text-sm"
                      placeholder="Ej. ACTA-NAC-2026-4412 o RESOL-TUT-091"
                      value={constancia}
                      onChange={(e) => setConstancia(e.target.value)}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-semibold text-[#0F172A] block mb-1">
                        Inicio vigencia (startsAt, ISO):
                      </label>
                      <input
                        type="date"
                        className="field-control text-sm"
                        value={startsAt}
                        onChange={(e) => setStartsAt(e.target.value)}
                        required
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-[#0F172A] block mb-1">
                        Término vigencia (endsAt, ISO):
                      </label>
                      <input
                        type="date"
                        className="field-control text-sm"
                        value={endsAt}
                        onChange={(e) => setEndsAt(e.target.value)}
                        required
                      />
                    </div>
                  </div>
                  <span className="text-[11px] text-[#64748B] block mt-1">
                    Intervalo estricto conforme a SDD 001 y auth.schemas.ts (startsAt &lt;= now &lt; endsAt). Se exige que endsAt sea estrictamente posterior a startsAt.
                  </span>
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setDecision("")}
                      className="text-xs px-3 py-1.5 text-[#64748B]"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={handleApprove}
                      disabled={!constancia.trim() || !startsAt.trim() || !endsAt.trim()}
                      className="solid text-xs px-4 py-1.5 disabled:opacity-40"
                    >
                      Confirmar aprobación y activar
                    </button>
                  </div>
                </div>
              )}

              {/* Rejection form */}
              {decision === "reject" && (
                <div className="border border-[#E76F51]/30 bg-[#FDF0E6]/30 p-4 rounded-xl space-y-3">
                  <h3 className="text-sm font-bold text-[#B83A1B]">
                    Rechazo de Solicitud de Representación
                  </h3>
                  <p className="text-xs text-[#334155]">
                    Especifica el motivo técnico o legal del rechazo (mínimo 10 caracteres). Este motivo será visible para el paciente solicitante.
                  </p>
                  <div>
                    <label className="text-xs font-semibold text-[#0F172A] block mb-1">
                      Motivo del rechazo (mínimo 10 caracteres):
                    </label>
                    <textarea
                      rows={3}
                      className="field-control text-sm w-full"
                      placeholder="Ej. El documento adjunto es ilegible y no permite acreditar el vínculo filial."
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                    />
                    <span className="text-[11px] text-[#64748B] block mt-1">
                      {rejectReason.trim().length}/10 caracteres mínimos
                    </span>
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setDecision("")}
                      className="text-xs px-3 py-1.5 text-[#64748B]"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={handleReject}
                      disabled={rejectReason.trim().length < 10}
                      className="text-xs px-4 py-1.5 bg-[#E76F51] text-white font-semibold rounded-lg hover:bg-[#B83A1B] disabled:opacity-40"
                    >
                      Confirmar rechazo
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </main>
  )
}
