import { describe, expect, it, vi } from 'vitest';
import { crearTransporteResend } from '../../../src/modules/identity/infrastructure/messaging/resend.transporter';

describe('crearTransporteResend', () => {
  it('envía el correo a la API de Resend con la clave en la cabecera', async () => {
    const fetchFn = vi.fn(async () => new Response(JSON.stringify({ id: 'abc' }), { status: 200 }));
    const transporte = crearTransporteResend('re_prueba', fetchFn as unknown as typeof fetch);

    const res = await transporte.sendMail({
      from: 'Hospital Regional de Ayacucho <onboarding@resend.dev>',
      to: 'paciente@example.com',
      subject: 'Establecer contraseña',
      text: 'Abra este enlace',
    });

    expect(res).toEqual({ id: 'abc' });
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.resend.com/emails');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer re_prueba');
    expect(JSON.parse(String(init.body))).toEqual({
      from: 'Hospital Regional de Ayacucho <onboarding@resend.dev>',
      to: ['paciente@example.com'],
      subject: 'Establecer contraseña',
      text: 'Abra este enlace',
    });
  });

  it('falla con el estado y el motivo de Resend, sin exponer el contenido', async () => {
    const fetchFn = vi.fn(
      async () => new Response(JSON.stringify({ message: 'Invalid API key' }), { status: 401 }),
    );
    const transporte = crearTransporteResend('re_mala', fetchFn as unknown as typeof fetch);

    await expect(
      transporte.sendMail({ from: 'a@b.pe', to: 'c@d.pe', subject: 'x', text: 'token-secreto' }),
    ).rejects.toThrow('Resend respondió 401: Invalid API key');
  });
});
