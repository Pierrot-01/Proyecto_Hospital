import type { SendMailOptions } from 'nodemailer';

/** Lo único que el worker de outbox necesita de un transporte de correo. */
export interface EnviadorCorreo {
  sendMail(opciones: SendMailOptions): Promise<unknown>;
}

const RESEND_URL = 'https://api.resend.com/emails';

function direccion(valor: SendMailOptions['from'] | SendMailOptions['to']): string[] {
  if (!valor) return [];
  const lista = Array.isArray(valor) ? valor : [valor];
  return lista.map((d) => (typeof d === 'string' ? d : `${d.name} <${d.address}>`));
}

/**
 * Envía correos por la API HTTPS de Resend. Se usa en producción, donde la plataforma no
 * permite SMTP saliente; en desarrollo se sigue usando SMTP contra MailHog.
 */
export function crearTransporteResend(apiKey: string, fetchFn: typeof fetch = fetch): EnviadorCorreo {
  return {
    async sendMail(opciones: SendMailOptions): Promise<unknown> {
      const respuesta = await fetchFn(RESEND_URL, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: direccion(opciones.from)[0],
          to: direccion(opciones.to),
          subject: opciones.subject,
          text: typeof opciones.text === 'string' ? opciones.text : undefined,
          html: typeof opciones.html === 'string' ? opciones.html : undefined,
        }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!respuesta.ok) {
        // El cuerpo de error de Resend no incluye el contenido del correo (ni enlaces ni tokens).
        let motivo = '';
        try {
          const cuerpo = (await respuesta.json()) as { message?: unknown };
          if (typeof cuerpo.message === 'string') motivo = `: ${cuerpo.message.slice(0, 200)}`;
        } catch {
          // Sin cuerpo JSON.
        }
        throw new Error(`Resend respondió ${respuesta.status}${motivo}`);
      }
      return respuesta.json();
    },
  };
}
