import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type { Client } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  crearAppDePrueba,
  integracionActiva,
  obtenerCsrf,
  PREFIJO,
} from './helpers/app';
import {
  conexionAdmin,
  crearUsuarioDePrueba,
  eliminarUsuario,
  type OpcionesUsuario,
  type UsuarioDePrueba,
} from './helpers/db';

const suite = integracionActiva ? describe : describe.skip;

suite('Integración: inicio de sesión (T073)', () => {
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

  async function usuario(opciones: OpcionesUsuario = {}): Promise<UsuarioDePrueba> {
    const creado = await crearUsuarioDePrueba(db, opciones);
    creados.push(creado.id);
    return creado;
  }

  async function login(
    agent: ReturnType<typeof request.agent>,
    documento: string,
    password: string,
    estado = 200,
  ) {
    const csrf = await obtenerCsrf(agent);
    return agent
      .post(`${PREFIJO}/auth/login`)
      .set('X-CSRF-Token', csrf)
      .send({ documentType: 'DNI', documentNumber: documento, password })
      .expect(estado);
  }

  it('autentica credenciales válidas y emite cookies HttpOnly SameSite=Strict', async () => {
    const cuenta = await usuario();
    const agent = request.agent(app.getHttpServer());

    const respuesta = await login(agent, cuenta.documento, cuenta.password);

    expect(respuesta.body.user.documentNumber).toBe(cuenta.documento);
    expect(respuesta.body.user.roles).toContain('PACIENTE');
    expect(JSON.stringify(respuesta.body)).not.toContain(cuenta.password);

    const cookies = respuesta.headers['set-cookie'] as unknown as string[];
    const unidas = cookies.join(';');
    expect(unidas).toContain('hr_session=');
    expect(unidas).toContain('hr_refresh=');
    expect(unidas).toMatch(/HttpOnly/i);
    expect(unidas).toMatch(/SameSite=Strict/i);

    const auditoria = await db.query(
      `SELECT 1 FROM audit_events WHERE actor_user_id = $1 AND event_type = 'LOGIN_SUCCESS'`,
      [cuenta.id],
    );
    expect(auditoria.rowCount).toBeGreaterThan(0);
  });

  it('devuelve 401 genérico para contraseña incorrecta y para cuenta inexistente', async () => {
    const cuenta = await usuario();
    const agent = request.agent(app.getHttpServer());

    const incorrecta = await login(agent, cuenta.documento, 'ClaveIncorrecta123!', 401);
    const inexistente = await login(
      agent,
      String(Math.floor(10_000_000 + Math.random() * 89_999_999)),
      'ClaveIncorrecta123!',
      401,
    );

    expect(incorrecta.body.code).toBe('INVALID_CREDENTIALS');
    expect(inexistente.body.code).toBe('INVALID_CREDENTIALS');
    expect(incorrecta.body.detail).toBe(inexistente.body.detail);

    const auditoria = await db.query(
      `SELECT event_type FROM audit_events
        WHERE actor_user_id = $1 AND event_type IN ('LOGIN_FAILED','LOGIN_BLOCKED')`,
      [cuenta.id],
    );
    expect(auditoria.rows.map((fila: { event_type: string }) => fila.event_type)).toContain(
      'LOGIN_FAILED',
    );
  });

  it('rechaza con 401 una cuenta inactiva sin revelar su estado', async () => {
    const cuenta = await usuario({ estado: 'INACTIVO' });
    const agent = request.agent(app.getHttpServer());

    const respuesta = await login(agent, cuenta.documento, cuenta.password, 401);
    expect(respuesta.body.code).toBe('INVALID_CREDENTIALS');
  });

  it('bloquea la cuenta con 423 tras cinco intentos fallidos y audita LOGIN_BLOCKED', async () => {
    const cuenta = await usuario();
    const agent = request.agent(app.getHttpServer());

    for (let intento = 1; intento <= 4; intento += 1) {
      await login(agent, cuenta.documento, 'ClaveIncorrecta123!', 401);
    }
    const bloqueada = await login(agent, cuenta.documento, 'ClaveIncorrecta123!', 423);

    expect(bloqueada.body.code).toBe('ACCOUNT_LOCKED');

    const estado = await db.query<{ status: string; failed_attempts: number }>(
      `SELECT status, failed_attempts FROM users WHERE id = $1`,
      [cuenta.id],
    );
    expect(estado.rows[0]?.status).toBe('BLOQUEADO');
    expect(estado.rows[0]?.failed_attempts).toBe(5);

    const auditoria = await db.query(
      `SELECT 1 FROM audit_events WHERE actor_user_id = $1 AND event_type = 'LOGIN_BLOCKED'`,
      [cuenta.id],
    );
    expect(auditoria.rowCount).toBeGreaterThan(0);
  });
});
