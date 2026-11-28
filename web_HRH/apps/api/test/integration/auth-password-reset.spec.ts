import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type { Client } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  cookieDe,
  crearAppDePrueba,
  integracionActiva,
  obtenerCsrf,
  PREFIJO,
} from './helpers/app';
import {
  conexionAdmin,
  crearUsuarioDePrueba,
  eliminarUsuario,
  type UsuarioDePrueba,
} from './helpers/db';

const suite = integracionActiva ? describe : describe.skip;

const NUEVA_PASSWORD = 'NuevaClave!2026X';

suite('Integración: recuperación de contraseña (T075)', () => {
  let app: NestFastifyApplication;
  let db: Client;
  const creados: string[] = [];

  beforeAll(async () => {
    app = await crearAppDePrueba();
    db = conexionAdmin();
    await db.connect();
  });

  afterAll(async () => {
    for (const id of creados) {
      await eliminarUsuario(db, id);
    }
    await db.end();
    await app.close();
  });

  async function usuario(): Promise<UsuarioDePrueba> {
    const creado = await crearUsuarioDePrueba(db);
    creados.push(creado.id);
    return creado;
  }

  async function iniciarSesion(cuenta: UsuarioDePrueba) {
    const agent = request.agent(app.getHttpServer());
    const csrf = await obtenerCsrf(agent);
    const respuesta = await agent
      .post(`${PREFIJO}/auth/login`)
      .set('X-CSRF-Token', csrf)
      .send({
        documentType: 'DNI',
        documentNumber: cuenta.documento,
        password: cuenta.password,
      })
      .expect(200);
    return { agent, respuesta };
  }

  async function solicitarRecuperacion(
    agent: ReturnType<typeof request.agent>,
    documento: string,
    estado = 202,
  ) {
    const csrf = await obtenerCsrf(agent);
    return agent
      .post(`${PREFIJO}/auth/password/forgot`)
      .set('X-CSRF-Token', csrf)
      .send({ documentType: 'DNI', documentNumber: documento })
      .expect(estado);
  }

  async function tokenDeOutbox(usuarioId: string): Promise<string> {
    const resultado = await db.query<{ token: string }>(
      `SELECT payload->>'token' AS token
         FROM outbox
        WHERE event_type = 'PASSWORD_RESET_REQUESTED'
          AND payload->>'usuario_id' = $1
        ORDER BY created_at DESC
        LIMIT 1`,
      [usuarioId],
    );
    return resultado.rows[0]?.token ?? '';
  }

  it('responde 202 de forma genérica exista o no la cuenta', async () => {
    const cuenta = await usuario();
    const agent = request.agent(app.getHttpServer());

    const existente = await solicitarRecuperacion(agent, cuenta.documento, 202);
    const inexistente = await solicitarRecuperacion(
      agent,
      String(Math.floor(10_000_000 + Math.random() * 89_999_999)),
      202,
    );

    expect(existente.text).toBe(inexistente.text);
    expect(existente.body).toEqual({});
  });

  it('crea un token de un solo uso, válido 30 minutos, y revoca todas las sesiones', async () => {
    const cuenta = await usuario();
    const { respuesta } = await iniciarSesion(cuenta);
    const cookieSesion = cookieDe(respuesta, 'hr_session');
    const agent = request.agent(app.getHttpServer());

    await solicitarRecuperacion(agent, cuenta.documento, 202);
    const token = await tokenDeOutbox(cuenta.id);
    expect(token.length).toBeGreaterThanOrEqual(32);

    const registro = await db.query<{ minutos: number }>(
      `SELECT EXTRACT(EPOCH FROM (expires_at - created_at)) / 60 AS minutos
         FROM password_reset_tokens
        WHERE user_id = $1
        ORDER BY created_at DESC
        LIMIT 1`,
      [cuenta.id],
    );
    expect(Number(registro.rows[0]?.minutos)).toBeCloseTo(30, 0);

    const csrf = await obtenerCsrf(agent);
    await agent
      .post(`${PREFIJO}/auth/password/reset`)
      .set('X-CSRF-Token', csrf)
      .send({ token, newPassword: NUEVA_PASSWORD })
      .expect(204);

    // La sesión emitida antes del restablecimiento queda revocada.
    await request(app.getHttpServer())
      .get(`${PREFIJO}/auth/me`)
      .set('Cookie', `hr_session=${cookieSesion}`)
      .expect(401);

    // El token es de un solo uso.
    await agent
      .post(`${PREFIJO}/auth/password/reset`)
      .set('X-CSRF-Token', csrf)
      .send({ token, newPassword: NUEVA_PASSWORD })
      .expect(410);

    // La nueva contraseña permite iniciar sesión.
    const nuevoAgente = request.agent(app.getHttpServer());
    const csrfLogin = await obtenerCsrf(nuevoAgente);
    await nuevoAgente
      .post(`${PREFIJO}/auth/login`)
      .set('X-CSRF-Token', csrfLogin)
      .send({ documentType: 'DNI', documentNumber: cuenta.documento, password: NUEVA_PASSWORD })
      .expect(200);

    const auditoria = await db.query<{ event_type: string }>(
      `SELECT event_type FROM audit_events
        WHERE actor_user_id = $1
          AND event_type IN ('PASSWORD_RESET_REQUESTED','PASSWORD_RESET_COMPLETED')`,
      [cuenta.id],
    );
    const eventos = auditoria.rows.map((fila) => fila.event_type);
    expect(eventos).toContain('PASSWORD_RESET_REQUESTED');
    expect(eventos).toContain('PASSWORD_RESET_COMPLETED');
  });

  it('rechaza con 410 un token expirado', async () => {
    const cuenta = await usuario();
    const agent = request.agent(app.getHttpServer());

    await solicitarRecuperacion(agent, cuenta.documento, 202);
    const token = await tokenDeOutbox(cuenta.id);

    await db.query(
      `UPDATE password_reset_tokens
          SET expires_at = now() - interval '1 minute'
        WHERE user_id = $1 AND used_at IS NULL`,
      [cuenta.id],
    );

    const csrf = await obtenerCsrf(agent);
    const respuesta = await agent
      .post(`${PREFIJO}/auth/password/reset`)
      .set('X-CSRF-Token', csrf)
      .send({ token, newPassword: NUEVA_PASSWORD })
      .expect(410);

    expect(respuesta.body.code).toBe('RESET_TOKEN_INVALID');
  });
});
