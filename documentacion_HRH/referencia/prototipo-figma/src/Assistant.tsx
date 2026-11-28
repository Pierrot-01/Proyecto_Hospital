import { useEffect, useRef, useState } from "react"

import type { Appointment } from "./appointments"
import { processAssistantQuery } from "./prototypeDomain"

const disclaimer =
  "Aviso Institucional: Este asistente es exclusivamente orientativo y educativo. No reemplaza la evaluación presencial de un médico facultativo ni prescribe tratamientos farmacéuticos."

type Message = {
  q: string
  answer: string
  source?: string
  emergency?: boolean
  book?: boolean
}

export default function Assistant({
  signedIn,
  appointments,
  book,
  login,
}: {
  signedIn: boolean
  appointments: Appointment[]
  book: (specialty: string) => void
  login: () => void
}) {
  const [open, show] = useState(location.hash === "#p09")

  const [messages, setMessages] = useState<Message[]>([])

  const [query, setQuery] = useState("")

  const [degradedMode, setDegradedMode] = useState(false)

  const dialog = useRef<HTMLDialogElement>(null)

  const end = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (open) dialog.current?.showModal()
    else dialog.current?.close()
  }, [open])

  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" })
  }, [messages])

  function ask(q: string) {
    if (!q.trim()) return

    const res = processAssistantQuery(q, appointments, signedIn, degradedMode)

    setMessages((old) => [
      ...old,
      {
        q,
        answer: res.answer,
        source: res.source,
        emergency: res.emergency,
        book: res.booking,
      },
    ])
    setQuery("")
  }

  return (
    <>
      <button className="ask-launch" onClick={() => show(true)}>
        Asistente
      </button>
      <dialog
        className="chat-drawer work"
        ref={dialog}
        onCancel={() => show(false)}
      >
        <header className="data-row">
          <div>
            <small>Hospital Las Mercedes · RAG Orientativo</small>
            <h2>Asistente de orientación</h2>
          </div>
          <button onClick={() => show(false)} aria-label="Cerrar asistente">
            Cerrar
          </button>
        </header>

        <div className="bg-[#F8FAFC] border-b border-[#E2E8F0] px-4 py-2 text-xs flex items-center justify-between">
          <label className="flex items-center gap-2 cursor-pointer font-medium text-[#64748B]">
            <input
              type="checkbox"
              checked={degradedMode}
              onChange={(e) => setDegradedMode(e.target.checked)}
            />
            Simular modo degradado (RAG sin conexión)
          </label>
          {degradedMode && (
            <span className="text-[10px] font-bold text-[#E76F51] uppercase tracking-wider">
              Modo degradado activo
            </span>
          )}
        </div>

        <div className="chat-log" aria-live="polite">
          {!messages.length && (
            <>
              <p>Selecciona una consulta o escribe tu pregunta.</p>
              {[
                "Mis citas",
                "Reservar en Traumatología",
                "Preparación de exámenes",
                "Tengo dolor de pecho y dificultad para respirar",
              ].map((q) => (
                <button key={q} onClick={() => ask(q)}>
                  {q}
                </button>
              ))}
            </>
          )}
          {messages.map((m, i) => (
            <article key={i}>
              <strong>{m.q}</strong>
              <p className={m.emergency ? "urgent font-semibold" : "notice"}>{m.answer}</p>
              {m.source && (
                <p className="text-[11px] text-[#088395] font-mono mt-1 border-t border-[#088395]/20 pt-1">
                  {m.source}
                </p>
              )}
              {m.emergency && (
                <div className="mt-2 p-2.5 bg-[#E76F51]/10 border border-[#E76F51]/30 rounded-lg text-xs text-[#B83A1B] font-semibold">
                  ⚠️ Acuda de inmediato al área de Emergencia presencial del hospital. Atención continua 24 horas.
                </div>
              )}
              <small>{disclaimer}</small>
              {(m.book ||
                (!signedIn && m.answer.startsWith("Inicia sesión"))) && (
                <button
                  onClick={() => {
                    show(false)
                    if (signedIn)
                      book(
                        /traumatolog|lumbar/i.test(m.q)
                          ? "traumatologia"
                          : "cardiologia",
                      )
                    else login()
                  }}
                >
                  {signedIn ? "Consultar horarios" : "Iniciar sesión"}
                </button>
              )}
            </article>
          ))}
          <div ref={end} />
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            ask(query)
          }}
        >
          <label>
            Tu consulta
            <input
              maxLength={500}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <button className="solid" disabled={!query.trim()}>
            Enviar
          </button>
        </form>
      </dialog>
    </>
  )
}
