import { describe, expect, it, vi } from 'vitest';
import { crearTransporteBrevo } from '../../../src/modules/identity/infrastructure/messaging/brevo.transporter';

describe('crearTransporteBrevo', () => {
  it('envía el correo a la API de Brevo con remitente y destinatario en su formato', async () => {
    const fetchFn = vi.fn(async () => new Response(JSON.stringify({ messageId: '<id@brevo>' }), { status: 201 }));
    const transporte = crearTransporteBrevo('xkeysib-prueba', fetchFn as unknown as typeof fetch);

    await transporte.sendMail({
      from: 'Hospital Regional de Ayacucho <portal@example.com>',
      to: 'paciente@example.com',
      subject: 'Establecer contraseña',
      text: 'Abra este enlace',
    });

    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect((init.headers as Record<string, string>)['api-key']).toBe('xkeysib-prueba');
    expect(JSON.parse(String(init.body))).toEqual({
      sender: { name: 'Hospital Regional de Ayacucho', email: 'portal@example.com' },
      to: [{ email: 'paciente@example.com' }],
      subject: 'Establecer contraseña',
      textContent: 'Abra este enlace',
    });
  });

  it('falla con el estado y el motivo de Brevo, sin exponer el contenido', async () => {
    const fetchFn = vi.fn(
      async () => new Response(JSON.stringify({ code: 'unauthorized', message: 'Key not found' }), { status: 401 }),
    );
    const transporte = crearTransporteBrevo('mala', fetchFn as unknown as typeof fetch);

    await expect(
      transporte.sendMail({ from: 'a@b.pe', to: 'c@d.pe', subject: 'x', text: 'token-secreto' }),
    ).rejects.toThrow('Brevo respondió 401: Key not found');
  });
});
