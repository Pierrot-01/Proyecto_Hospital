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

suite('Integración: ciclo de vida de la sesión (T074)', () => {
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

  it('el cierre de sesión invalida la sesión en el servidor y audita LOGOUT', async () => {
    const cuenta = await usuario();
    const { agent, respuesta } = await iniciarSesion(cuenta);
    const sessionId = String(respuesta.body.sessionId);
    const cookieSesion = cookieDe(respuesta, 'hr_session');

    const csrf = await obtenerCsrf(agent);
    await agent.post(`${PREFIJO}/auth/logout`).set('X-CSRF-Token', csrf).expect(204);

    const estado = await db.query<{ status: string }>(
      `SELECT status FROM sessions WHERE id = $1`,
      [sessionId],
    );
    expect(estado.rows[0]?.status).toBe('CERRADA');

    await request(app.getHttpServer())
      .get(`${PREFIJO}/auth/me`)
      .set('Cookie', `hr_session=${cookieSesion}`)
      .expect(401);

    const auditoria = await db.query(
      `SELECT 1 FROM audit_events WHERE actor_user_id = $1 AND event_type = 'LOGOUT'`,
      [cuenta.id],
    );
    expect(auditoria.rowCount).toBeGreaterThan(0);
  });

  it('rota el refresh token y revoca la sesión al detectar reutilización', async () => {
    const cuenta = await usuario();
    const { agent, respuesta } = await iniciarSesion(cuenta);
    const sessionId = String(respuesta.body.sessionId);
    const refreshOriginal = cookieDe(respuesta, 'hr_refresh');

    const csrf = await obtenerCsrf(agent);
    const rotada = await agent
      .post(`${PREFIJO}/auth/refresh`)
      .set('X-CSRF-Token', csrf)
      .expect(200);
    const refreshNuevo = cookieDe(rotada, 'hr_refresh');

    expect(refreshNuevo).not.toBe(refreshOriginal);

    await request(app.getHttpServer())
      .post(`${PREFIJO}/auth/refresh`)
      .set('X-CSRF-Token', csrf)
      .set('Cookie', `hr_refresh=${refreshOriginal}`)
      .expect(401);

    const estado = await db.query<{ status: string }>(
      `SELECT status FROM sessions WHERE id = $1`,
      [sessionId],
    );
    expect(estado.rows[0]?.status).toBe('REVOCADA');

    await agent.get(`${PREFIJO}/auth/me`).expect(401);

    const auditoria = await db.query(
      `SELECT 1 FROM audit_events
        WHERE actor_user_id = $1 AND event_type = 'SESSION_REUSE_DETECTED'`,
      [cuenta.id],
    );
    expect(auditoria.rowCount).toBeGreaterThan(0);
  });

  it('expira la sesión tras 15 minutos de inactividad', async () => {
    const cuenta = await usuario();
    const { agent, respuesta } = await iniciarSesion(cuenta);
    const sessionId = String(respuesta.body.sessionId);

    await db.query(
      `UPDATE sessions SET last_seen_at = now() - interval '16 minutes' WHERE id = $1`,
      [sessionId],
    );

    await agent.get(`${PREFIJO}/auth/me`).expect(401);

    const estado = await db.query<{ status: string }>(
      `SELECT status FROM sessions WHERE id = $1`,
      [sessionId],
    );
    expect(estado.rows[0]?.status).toBe('EXPIRADA');
  });

  it('expira la sesión de forma absoluta a las 8 horas', async () => {
    const cuenta = await usuario();
    const { agent, respuesta } = await iniciarSesion(cuenta);
    const sessionId = String(respuesta.body.sessionId);

    await db.query(
      `UPDATE sessions
          SET created_at = now() - interval '9 hours',
              last_seen_at = now()
        WHERE id = $1`,
      [sessionId],
    );

    await agent.get(`${PREFIJO}/auth/me`).expect(401);

    const estado = await db.query<{ status: string }>(
      `SELECT status FROM sessions WHERE id = $1`,
      [sessionId],
    );
    expect(estado.rows[0]?.status).toBe('EXPIRADA');
  });
});
