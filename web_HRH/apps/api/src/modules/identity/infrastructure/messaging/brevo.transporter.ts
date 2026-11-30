import type { SendMailOptions } from 'nodemailer';
import type { EnviadorCorreo } from './resend.transporter';

const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';

type Contacto = { email: string; name?: string };

/** Convierte "Nombre <correo>" (o un objeto de nodemailer) en el formato de Brevo. */
function contacto(valor: unknown): Contacto | null {
  if (!valor) return null;
  if (typeof valor === 'string') {
    const m = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(valor);
    if (m) return m[1] ? { name: m[1].replace(/^"|"$/g, ''), email: m[2]! } : { email: m[2]! };
    return { email: valor.trim() };
  }
  const v = valor as { address?: string; name?: string };
  return v.address ? { email: v.address, ...(v.name ? { name: v.name } : {}) } : null;
}

function contactos(valor: SendMailOptions['to']): Contacto[] {
  const lista = Array.isArray(valor) ? valor : [valor];
  return lista.map(contacto).filter((c): c is Contacto => c !== null);
}

/**
 * Envía correos por la API HTTPS de Brevo (correo transaccional). El remitente debe estar
 * verificado en Brevo; los destinatarios pueden ser cualquier correo.
 */
export function crearTransporteBrevo(apiKey: string, fetchFn: typeof fetch = fetch): EnviadorCorreo {
  return {
    async sendMail(opciones: SendMailOptions): Promise<unknown> {
      const respuesta = await fetchFn(BREVO_URL, {
        method: 'POST',
        headers: { 'api-key': apiKey, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          sender: contacto(opciones.from),
          to: contactos(opciones.to),
          subject: opciones.subject,
          textContent: typeof opciones.text === 'string' ? opciones.text : undefined,
          htmlContent: typeof opciones.html === 'string' ? opciones.html : undefined,
        }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!respuesta.ok) {
        // El cuerpo de error de Brevo no incluye el contenido del correo (ni enlaces ni tokens).
        let motivo = '';
        try {
          const cuerpo = (await respuesta.json()) as { message?: unknown };
          if (typeof cuerpo.message === 'string') motivo = `: ${cuerpo.message.slice(0, 200)}`;
        } catch {
          // Sin cuerpo JSON.
        }
        throw new Error(`Brevo respondió ${respuesta.status}${motivo}`);
      }
      return respuesta.json();
    },
  };
}
