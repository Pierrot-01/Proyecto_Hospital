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

suite('Integración: Autorización RBAC y Titularidad (T109)', () => {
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

  async function iniciarSesion(
    agent: ReturnType<typeof request.agent>,
    documento: string,
    password: string,
  ): Promise<void> {
    const csrfToken = await obtenerCsrf(agent);
    await agent
      .post(`${PREFIJO}/auth/login`)
      .set('x-csrf-token', csrfToken)
      .send({
        documentType: 'DNI',
        documentNumber: documento,
        password,
      })
      .expect(200);
  }

  it('deniega acceso con 403 a un PACIENTE que intenta consultar endpoints de administración', async () => {
    const paciente = await usuario({ rol: 'PACIENTE' });
    const agent = request.agent(app.getHttpServer());
    await iniciarSesion(agent, paciente.documento, paciente.password);

    // Intento de acceder a gestión de usuarios (exclusivo de ADMINISTRADOR)
    const respuesta = await agent.get(`${PREFIJO}/users`).expect(403);
    expect(respuesta.body.detail ?? respuesta.body.code ?? respuesta.body.message).toBeDefined();
  });

  it('deniega acceso o responde con 404 genérico si un PACIENTE intenta consultar datos de otro paciente ajeno', async () => {
    const paciente1 = await usuario({ rol: 'PACIENTE' });
    const paciente2 = await usuario({ rol: 'PACIENTE' });

    const agent = request.agent(app.getHttpServer());
    await iniciarSesion(agent, paciente1.documento, paciente1.password);

    // Intento de consultar datos del paciente2 usando la sesión del paciente1
    const respuesta = await agent
      .get(`${PREFIJO}/pacientes/${paciente2.id}/citas`)
      .expect((res) => {
        expect([403, 404]).toContain(res.status);
      });

    expect(respuesta.body).toBeDefined();
  });

  it('permite al usuario consultar su propia información mediante GET /auth/me', async () => {
    const paciente = await usuario({ rol: 'PACIENTE' });
    const agent = request.agent(app.getHttpServer());
    await iniciarSesion(agent, paciente.documento, paciente.password);

    const respuesta = await agent.get(`${PREFIJO}/auth/me`).expect(200);
    expect(respuesta.body.id).toBe(paciente.id);
    expect(respuesta.body.roles).toContain('PACIENTE');
  });
});
