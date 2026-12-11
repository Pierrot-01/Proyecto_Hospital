import { useMutation } from '@tanstack/react-query';
import type { RagQueryResponse } from '@hhrh/contracts';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { HOSPITAL } from '../../../shared/config/hospital';
import { ApiError } from '../../../shared/lib/http-client';
import { AlertTriangleIcon, CloseIcon, ExternalLinkIcon } from '../../../shared/ui/icons';
import { asistenteApi } from '../api/asistente.api';
import '../asistente.css';

type Mensaje =
  | { de: 'usuario'; texto: string }
  | { de: 'asistente'; respuesta: RagQueryResponse }
  | { de: 'error'; texto: string };

const SUGERENCIAS = ['¿Cómo reservo una cita?', '¿Cuál es el teléfono de citas?', '¿Cuándo veo mis resultados?', '¿Dónde queda el hospital?'];

function IconoChat({ size = 22 }: { size?: number }): React.JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  );
}

/**
 * Asistente automático del portal. Solo informa sobre el hospital y el uso del portal, con
 * fuentes verificadas; no diagnostica ni receta (OMS 2024 · Ley N.° 31814 y su reglamento).
 */
export function AsistenteWidget({ enPortal = false }: { enPortal?: boolean }): React.JSX.Element {
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState('');
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const finRef = useRef<HTMLDivElement>(null);
  const entradaRef = useRef<HTMLTextAreaElement>(null);

  const preguntar = useMutation({
    mutationFn: (q: string) => asistenteApi.preguntar(q),
    onSuccess: (respuesta) => setMensajes((m) => [...m, { de: 'asistente', respuesta }]),
    onError: (e) =>
      setMensajes((m) => [
        ...m,
        {
          de: 'error',
          texto:
            e instanceof ApiError && e.status === 429
              ? 'Hizo muchas preguntas seguidas. Espere un minuto e intente de nuevo.'
              : `No pude responder ahora. Llame a citas al ${HOSPITAL.telefonoCitas}.`,
        },
      ]),
  });

  useEffect(() => {
    finRef.current?.scrollIntoView({ block: 'end' });
  }, [mensajes, preguntar.isPending]);

  useEffect(() => {
    if (abierto) entradaRef.current?.focus();
  }, [abierto]);

  const enviar = (q: string): void => {
    const limpia = q.trim();
    if (limpia.length < 3 || preguntar.isPending) return;
    setMensajes((m) => [...m, { de: 'usuario', texto: limpia }]);
    setTexto('');
    preguntar.mutate(limpia);
  };

  return (
    <>
      {abierto ? (
        <section className="asis-panel" role="dialog" aria-label="Asistente del hospital" aria-modal="false">
          <header className="asis-panel__head">
            <div>
              <strong>Asistente del hospital</strong>
              <span>Automático · responde con información oficial</span>
            </div>
            <button type="button" className="asis-panel__cerrar" aria-label="Cerrar asistente" onClick={() => setAbierto(false)}>
              <CloseIcon size={18} />
            </button>
          </header>

          <div className="asis-panel__cuerpo" aria-live="polite">
            <div className="asis-msg asis-msg--asistente">
              <p>
                Hola. Puedo ayudarle con dudas sobre el hospital y el uso del portal: citas, horarios, teléfonos,
                resultados o su cuenta. <strong>No doy diagnósticos ni recetas</strong>, y no escriba datos personales.
              </p>
              <p className="asis-msg__nota">Ante una emergencia llame al SAMU {HOSPITAL.samu}.</p>
            </div>

            {mensajes.length === 0 ? (
              <div className="asis-sugerencias" aria-label="Preguntas frecuentes">
                {SUGERENCIAS.map((s) => (
                  <button key={s} type="button" onClick={() => enviar(s)}>
                    {s}
                  </button>
                ))}
              </div>
            ) : null}

            {mensajes.map((m, i) =>
              m.de === 'usuario' ? (
                <div key={i} className="asis-msg asis-msg--usuario">
                  <p>{m.texto}</p>
                </div>
              ) : m.de === 'error' ? (
                <div key={i} className="asis-msg asis-msg--error" role="alert">
                  <p>{m.texto}</p>
                </div>
              ) : (
                <div key={i} className={`asis-msg asis-msg--asistente${m.respuesta.isEmergencyAlert ? ' asis-msg--emergencia' : ''}`}>
                  {m.respuesta.isEmergencyAlert && m.respuesta.emergencyNotice ? (
                    <p className="asis-msg__alerta">
                      <AlertTriangleIcon size={16} /> {m.respuesta.emergencyNotice}
                    </p>
                  ) : null}
                  {m.respuesta.answer.split('\n').filter(Boolean).map((linea, j) => (
                    <p key={j}>{linea}</p>
                  ))}
                  {m.respuesta.suggestedSpecialty ? (
                    <p>
                      <Link to={enPortal ? '/app/appointments/book' : '/login'}>
                        Reservar cita en {m.respuesta.suggestedSpecialty.specialtyName}
                      </Link>
                    </p>
                  ) : null}
                  {m.respuesta.sources.length > 0 ? (
                    <div className="asis-fuentes">
                      <span>Fuente{m.respuesta.sources.length > 1 ? 's' : ''}:</span>
                      <ul>
                        {m.respuesta.sources.slice(0, 2).map((f) => (
                          <li key={f.title}>
                            {f.url ? (
                              <a href={f.url} target={f.url.startsWith('http') ? '_blank' : undefined} rel="noreferrer">
                                {f.title} {f.url.startsWith('http') ? <ExternalLinkIcon size={12} /> : null}
                              </a>
                            ) : (
                              f.title
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  <p className="asis-msg__nota">
                    {m.respuesta.mode === 'IA' ? 'Redactado por IA a partir de las fuentes citadas. ' : ''}
                    {m.respuesta.disclaimer}
                  </p>
                </div>
              ),
            )}
            {preguntar.isPending ? (
              <div className="asis-msg asis-msg--asistente" aria-label="Buscando respuesta">
                <span className="asis-escribiendo" aria-hidden="true"><i /><i /><i /></span>
              </div>
            ) : null}
            <div ref={finRef} />
          </div>

          <form
            className="asis-panel__form"
            onSubmit={(e) => {
              e.preventDefault();
              enviar(texto);
            }}
          >
            <label htmlFor="asis-pregunta" className="sr-only">Escriba su pregunta</label>
            <textarea
              id="asis-pregunta"
              ref={entradaRef}
              rows={1}
              maxLength={300}
              value={texto}
              placeholder="Escriba su pregunta…"
              onChange={(e) => setTexto(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  enviar(texto);
                }
              }}
            />
            <button type="submit" disabled={texto.trim().length < 3 || preguntar.isPending}>
              Enviar
            </button>
          </form>
        </section>
      ) : null}

      <button
        type="button"
        className="asis-boton"
        aria-expanded={abierto}
        aria-label={abierto ? 'Cerrar asistente' : 'Abrir asistente: ¿tiene dudas?'}
        onClick={() => setAbierto((a) => !a)}
      >
        {abierto ? <CloseIcon size={22} /> : <IconoChat />}
        {!abierto ? <span>¿Dudas?</span> : null}
      </button>
    </>
  );
}
