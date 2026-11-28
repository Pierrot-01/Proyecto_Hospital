import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { ConfigService } from '@nestjs/config';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type Redis from 'ioredis';
import type { Transporter } from 'nodemailer';
import type { Client } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Env } from '../../src/shared/config/env.schema';
import { REDIS } from '../../src/shared/redis/redis.module';
import { OutboxWorker } from '../../src/modules/identity/infrastructure/messaging/outbox.worker';
import {
  IDENTITY_UNIT_OF_WORK,
  OUTBOX_REPOSITORY,
  PACIENTE_PORT,
  REPRESENTACION_REPOSITORY,
  USUARIO_REPOSITORY,
} from '../../src/modules/identity/application/ports/tokens';
import type {
  IdentityTransaction,
  IdentityUnitOfWork,
} from '../../src/modules/identity/application/ports/identity-unit-of-work.port';
import type { OutboxMessage, OutboxRepository } from '../../src/modules/identity/application/ports/outbox.repository';
import type { RepresentacionRepository } from '../../src/modules/identity/application/ports/representacion.repository';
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
const MAILHOG_API_URL = process.env.MAILHOG_API_URL ?? 'http://localhost:8025';

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T | PromiseLike<T>) => void;
}

function crearDeferred<T = void>(): Deferred<T> {
  let resolve!: (value: T | PromiseLike<T>) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

interface MailHogMessage {
  Content?: {
    Headers?: Record<string, string[]>;
    Body?: string;
  };
}

async function buscarCorreosMailHogPara(emailDestino: string): Promise<MailHogMessage[]> {
  const res = await fetch(
    `${MAILHOG_API_URL}/api/v2/search?kind=to&query=${encodeURIComponent(emailDestino)}`,
  );
  if (!res.ok) {
    throw new Error(`MailHog API respondió HTTP ${res.status}`);
  }
  const body = (await res.json()) as { items?: MailHogMessage[] };
  return body.items ?? [];
}

suite(
  'Integración de Identidad (Hallazgos A, B, C y D): Concurrencia Admin, Acceso Inicial, Evidencia de Representación y Filiación sin Atribuciones Falsas',
  () => {
    let app: NestFastifyApplication;
    let db: Client;
    let redis: Redis;
    let identityUoW: IdentityUnitOfWork;
    let representacionRepo: RepresentacionRepository;

    const usuariosCreados = new Set<string>();
    const pacientesCreados = new Set<string>();
    const representacionesCreadas = new Set<string>();
    let idsAdminsPreviosEnDb: string[] = [];

    beforeAll(async () => {
      if (process.env.IDENTITY_BROWSER_TESTS === '1') process.env.WEB_PUBLIC_ORIGIN = 'http://localhost:5187';
      app = await crearAppDePrueba();
      db = conexionAdmin();
      await db.connect();
      redis = app.get<Redis>(REDIS);
      identityUoW = app.get<IdentityUnitOfWork>(IDENTITY_UNIT_OF_WORK);
      representacionRepo = app.get<RepresentacionRepository>(REPRESENTACION_REPOSITORY);

      // Aislar temporalmente cualquier administrador activo preexistente en hhrh_test para probar con exactitud el umbral del último administrador,
      // restaurándolo íntegramente al finalizar la suite sin borrar datos ajenos.
      const previos = await db.query<{ id: string }>(
        `SELECT u.id FROM users u
         INNER JOIN user_roles ur ON ur.user_id = u.id
         WHERE ur.role_code = 'ADMINISTRADOR' AND u.status = 'ACTIVO'`,
      );
      idsAdminsPreviosEnDb = previos.rows.map((r) => r.id);
      if (idsAdminsPreviosEnDb.length > 0) {
        await db.query(`UPDATE users SET status = 'INACTIVO' WHERE id = ANY($1::uuid[])`, [
          idsAdminsPreviosEnDb,
        ]);
      }
    });

    afterAll(async () => {
      if (idsAdminsPreviosEnDb.length > 0) {
        await db.query(`UPDATE users SET status = 'ACTIVO' WHERE id = ANY($1::uuid[])`, [
          idsAdminsPreviosEnDb,
        ]);
      }
      for (const repId of representacionesCreadas) {
        await db.query('DELETE FROM representations WHERE id = $1', [repId]).catch(() => undefined);
      }
      for (const pacId of pacientesCreados) {
        await db.query('DELETE FROM patients WHERE id = $1', [pacId]).catch(() => undefined);
      }
      for (const userId of usuariosCreados) {
        await eliminarUsuario(db, userId).catch(() => undefined);
      }
      await db.end();
      await app.close();
    });

    async function crearCuentaSemilla(
      rol: string,
      email?: string | null,
    ): Promise<UsuarioDePrueba> {
      const creado = await crearUsuarioDePrueba(
        db,
        email === undefined ? { rol } : { rol, email },
      );
      usuariosCreados.add(creado.id);
      return creado;
    }

    async function desactivarAdminsDePruebaCreados(): Promise<void> {
      const ids = [...usuariosCreados];
      if (ids.length > 0) {
        await db.query(
          `UPDATE users SET status = 'INACTIVO'
           WHERE id = ANY($1::uuid[])
             AND EXISTS (SELECT 1 FROM user_roles ur WHERE ur.user_id = users.id AND ur.role_code = 'ADMINISTRADOR')`,
          [ids],
        );
      }
    }

    async function autenticar(cuenta: UsuarioDePrueba) {
      const agent = request.agent(app.getHttpServer());
      const csrfLogin = await obtenerCsrf(agent);
      const loginRes = await agent
        .post(`${PREFIJO}/auth/login`)
        .set('X-CSRF-Token', csrfLogin)
        .send({
          documentType: 'DNI',
          documentNumber: cuenta.documento,
          password: cuenta.password,
        })
        .expect(200);
      const csrf = await obtenerCsrf(agent);
      return {
        agent,
        csrf,
        sessionCookie: cookieDe(loginRes, 'hr_session'),
      };
    }

    function crearOutboxWorkerParaUsuario(
      targetUserId: string,
      customTransporter?: Transporter,
    ): OutboxWorker {
      const repoReal = app.get<OutboxRepository>(OUTBOX_REPOSITORY);
      const repoFiltrado: OutboxRepository = {
        enqueue: (t, p) => repoReal.enqueue(t, p),
        markSent: (id) => repoReal.markSent(id),
        markFailed: (id, err, att) => repoReal.markFailed(id, err, att),
        async claimBatch(): Promise<OutboxMessage[]> {
          const r = await db.query<{
            id: string;
            event_type: string;
            payload: Record<string, unknown>;
            attempts: number;
          }>(
            `UPDATE outbox
                SET status = 'PROCESSING',
                    attempts = attempts + 1
              WHERE id IN (
                SELECT id FROM outbox
                 WHERE status = 'PENDING'
                   AND next_attempt_at <= now()
                   AND payload->>'usuario_id' = $1
                 ORDER BY created_at ASC
                 FOR UPDATE SKIP LOCKED
              )
              RETURNING id, event_type, payload, attempts`,
            [targetUserId],
          );
          return r.rows.map((f) => ({
            id: f.id,
            eventType: f.event_type,
            payload: f.payload,
            attempts: f.attempts,
          }));
        },
      };

      return new OutboxWorker(
        repoFiltrado,
        app.get<ConfigService<Env, true>>(ConfigService),
        app.get(PACIENTE_PORT),
        app.get(USUARIO_REPOSITORY),
        app.get(REPRESENTACION_REPOSITORY),
        customTransporter,
      );
    }

    describe('1. Protección del Último Administrador ante Concurrencia Controlada (Hallazgo A)', () => {
      it('1.1 Dos cambios de rol simultáneos sobre los 2 únicos administradores activos rechazan uno (409), conservan 1 administrador activo y no dejan auditoría de éxito en el rechazado', async () => {
        await desactivarAdminsDePruebaCreados();
        const adminA = await crearCuentaSemilla('ADMINISTRADOR');
        const adminB = await crearCuentaSemilla('ADMINISTRADOR');

        const { agent: agentA, csrf: csrfA } = await autenticar(adminA);
        const { agent: agentB, csrf: csrfB } = await autenticar(adminB);

        const ambosEnFronteraTransaccional = crearDeferred<void>();
        let enBarrera = 0;
        const executeOriginal = identityUoW.execute.bind(identityUoW);

        const spyUoW = vi
          .spyOn(identityUoW, 'execute')
          .mockImplementation(async <T>(op: (tx: IdentityTransaction) => Promise<T>) => {
            enBarrera += 1;
            if (enBarrera >= 2) {
              ambosEnFronteraTransaccional.resolve();
            }
            await ambosEnFronteraTransaccional.promise;
            return executeOriginal(op);
          });

        let resQuitarA!: request.Response;
        let resQuitarB!: request.Response;
        try {
          [resQuitarA, resQuitarB] = await Promise.all([
            agentB
              .put(`${PREFIJO}/users/${adminA.id}/roles`)
              .set('X-CSRF-Token', csrfB)
              .send({ roles: ['AGENTE_ADMISION'] })
              .then((r) => r),
            agentA
              .put(`${PREFIJO}/users/${adminB.id}/roles`)
              .set('X-CSRF-Token', csrfA)
              .send({ roles: ['AGENTE_ADMISION'] })
              .then((r) => r),
          ]);
        } finally {
          ambosEnFronteraTransaccional.resolve();
          spyUoW.mockRestore();
        }

        expect([resQuitarA.status, resQuitarB.status].sort((a, b) => a - b)).toEqual([200, 409]);

        const idRechazado = resQuitarA.status === 409 ? adminA.id : adminB.id;
        const idModificado = resQuitarA.status === 200 ? adminA.id : adminB.id;

        // Exactamente 1 administrador activo permanece en PostgreSQL
        const conteoAdmins = await db.query<{ id: string }>(
          `SELECT u.id FROM users u
           INNER JOIN user_roles ur ON ur.user_id = u.id
           WHERE ur.role_code = 'ADMINISTRADOR' AND u.status = 'ACTIVO'`,
        );
        expect(conteoAdmins.rows.map((r) => r.id)).toEqual([idRechazado]);

        // La operación rechazada no dejó cambios parciales ni auditoría de éxito
        const auditExitoRechazado = await db.query(
          `SELECT 1 FROM audit_events
           WHERE resource_type = 'USER'
             AND resource_id = $1
             AND event_type IN ('ROLE_ASSIGNED', 'ROLE_REVOKED')
             AND result = 'SUCCESS'`,
          [idRechazado],
        );
        expect(auditExitoRechazado.rowCount).toBe(0);

        const auditExitoModificado = await db.query(
          `SELECT 1 FROM audit_events
           WHERE resource_type = 'USER'
             AND resource_id = $1
             AND event_type IN ('ROLE_ASSIGNED', 'ROLE_REVOKED')
             AND result = 'SUCCESS'`,
          [idModificado],
        );
        expect(auditExitoModificado.rowCount).toBe(1);
      }, 20_000);

      it('1.2 Carrera cruzada (retiro de rol vs bloqueo administrativo simultáneo) conserva al último administrador con su sesión intacta, y permite operaciones legítimas cuando hay más de un admin', async () => {
        await desactivarAdminsDePruebaCreados();
        const admin1 = await crearCuentaSemilla('ADMINISTRADOR');
        const admin2 = await crearCuentaSemilla('ADMINISTRADOR');
        // Asignar un segundo rol no administrativo a admin1 para que DELETE /roles/ADMINISTRADOR sea individualmente válido
        await db.query(
          `INSERT INTO user_roles (user_id, role_code) VALUES ($1, 'AUDITOR') ON CONFLICT DO NOTHING`,
          [admin1.id],
        );

        const ses1 = await autenticar(admin1);
        const ses2 = await autenticar(admin2);

        const barrera = crearDeferred<void>();
        let llegadas = 0;
        const executeOriginal = identityUoW.execute.bind(identityUoW);

        const spyUoW = vi
          .spyOn(identityUoW, 'execute')
          .mockImplementation(async <T>(op: (tx: IdentityTransaction) => Promise<T>) => {
            llegadas += 1;
            if (llegadas >= 2) {
              barrera.resolve();
            }
            await barrera.promise;
            return executeOriginal(op);
          });

        let resDeleteRol1!: request.Response;
        let resBlock2!: request.Response;
        try {
          [resDeleteRol1, resBlock2] = await Promise.all([
            ses2.agent
              .delete(`${PREFIJO}/users/${admin1.id}/roles/ADMINISTRADOR`)
              .set('X-CSRF-Token', ses2.csrf)
              .send()
              .then((r) => r),
            ses1.agent
              .patch(`${PREFIJO}/users/${admin2.id}`)
              .set('X-CSRF-Token', ses1.csrf)
              .send({ status: 'BLOQUEADO' })
              .then((r) => r),
          ]);
        } finally {
          barrera.resolve();
          spyUoW.mockRestore();
        }

        // Exactamente una operación tiene éxito (204 en DELETE rol o 200 en PATCH bloqueo) y la otra es rechazada con 409
        const codigos = [resDeleteRol1.status, resBlock2.status].sort((a, b) => a - b);
        expect([[200, 409], [204, 409]]).toContainEqual(codigos);

        if (resBlock2.status === 409) {
          // El bloqueo sobre admin2 fue rechazado: su sesión activa permanece intacta y él queda como único admin activo
          await request(app.getHttpServer())
            .get(`${PREFIJO}/auth/me`)
            .set('Cookie', `hr_session=${ses2.sessionCookie}`)
            .expect(200);
        } else {
          // Ganó el bloqueo sobre admin2 (200): su sesión fue invalidada y el retiro de rol sobre admin1 fue rechazado (409)
          await request(app.getHttpServer())
            .get(`${PREFIJO}/auth/me`)
            .set('Cookie', `hr_session=${ses2.sessionCookie}`)
            .expect(401);
          await request(app.getHttpServer())
            .get(`${PREFIJO}/auth/me`)
            .set('Cookie', `hr_session=${ses1.sessionCookie}`)
            .expect(200);
        }

        // Permanece exactamente 1 administrador activo
        const adminsVigentes = await db.query<{ id: string }>(
          `SELECT u.id FROM users u
           INNER JOIN user_roles ur ON ur.user_id = u.id
           WHERE ur.role_code = 'ADMINISTRADOR' AND u.status = 'ACTIVO'`,
        );
        expect(adminsVigentes.rows).toHaveLength(1);
        const idSobreviviente = adminsVigentes.rows[0]!.id;

        // Operación legítima funciona cuando se incorpora otro administrador activo
        const admExtra = await crearCuentaSemilla('ADMINISTRADOR');
        const sesExtra = await autenticar(admExtra);
        await sesExtra.agent
          .patch(`${PREFIJO}/users/${idSobreviviente}`)
          .set('X-CSRF-Token', sesExtra.csrf)
          .send({ status: 'INACTIVO' })
          .expect(200);
      }, 20_000);
    });

    describe('2. Acceso Inicial de Cuentas Nuevas Creadas desde Administración (Hallazgo B)', () => {
      it('completa el recorrido creación (INACTIVO) → activación → resiliencia Outbox/MailHog → caducidad y uso único → inicio de sesión y operación de rol, y bloquea activación sin correo', async () => {
        await desactivarAdminsDePruebaCreados();
        const admin = await crearCuentaSemilla('ADMINISTRADOR');
        const { agent: adminAgent, csrf: adminCsrf } = await autenticar(admin);

        const docNuevo = String(Math.floor(10_000_000 + Math.random() * 89_999_999));
        const emailNuevo = `alta.lab.${randomUUID().slice(0, 8)}@hospital-las-mercedes.test`;

        // 1. Alta administrativa: nace en estado INACTIVO sin exponer contraseña ni token
        const altaRes = await adminAgent
          .post(`${PREFIJO}/users`)
          .set('X-CSRF-Token', adminCsrf)
          .send({
            documentType: 'DNI',
            documentNumber: docNuevo,
            firstName: 'Lucía',
            lastName: 'Paredes',
            email: emailNuevo,
            roles: ['LABORATORIO'],
          })
          .expect(201);

        const nuevoUserId = String(altaRes.body.id);
        usuariosCreados.add(nuevoUserId);
        expect(altaRes.body.status).toBe('INACTIVO');
        expect(altaRes.body.roles).toEqual(['LABORATORIO']);
        expect(JSON.stringify(altaRes.body)).not.toMatch(/password|token|Temp#/i);

        // 2. Cuenta sin correo: no puede activarse sin mecanismo aprobado de entrega inicial (422)
        const docSinCorreo = String(Math.floor(10_000_000 + Math.random() * 89_999_999));
        const altaSinCorreo = await adminAgent
          .post(`${PREFIJO}/users`)
          .set('X-CSRF-Token', adminCsrf)
          .send({
            documentType: 'DNI',
            documentNumber: docSinCorreo,
            firstName: 'Mario',
            lastName: 'SinCorreo',
            email: null,
            roles: ['LABORATORIO'],
          })
          .expect(201);
        usuariosCreados.add(String(altaSinCorreo.body.id));

        await adminAgent
          .patch(`${PREFIJO}/users/${String(altaSinCorreo.body.id)}`)
          .set('X-CSRF-Token', adminCsrf)
          .send({ status: 'ACTIVO' })
          .expect(422);

        // 3. Activación de la cuenta con correo: emite token SHA-256 de 30 min y evento en outbox
        const activarRes = await adminAgent
          .patch(`${PREFIJO}/users/${nuevoUserId}`)
          .set('X-CSRF-Token', adminCsrf)
          .send({ status: 'ACTIVO' })
          .expect(200);
        expect(activarRes.body.status).toBe('ACTIVO');

        // 4. Resiliencia ante fallo SMTP: el fallo de envío conserva la cuenta ACTIVA y deja outbox en PENDING para reintento
        const smtpCaido = {
          sendMail: vi.fn().mockRejectedValue(new Error('SMTP connection refused 127.0.0.1:1025')),
        } as unknown as Transporter;
        await crearOutboxWorkerParaUsuario(nuevoUserId, smtpCaido).procesar();

        const outboxTrasFallo = await db.query<{
          id: string;
          status: string;
          attempts: number;
          last_error: string;
          token: string;
        }>(
          `SELECT id, status, attempts, last_error, payload->>'token' AS token
             FROM outbox
            WHERE event_type = 'PASSWORD_RESET_REQUESTED'
              AND payload->>'usuario_id' = $1
            ORDER BY created_at DESC LIMIT 1`,
          [nuevoUserId],
        );
        expect(outboxTrasFallo.rows[0]?.status).toBe('PENDING');
        expect(outboxTrasFallo.rows[0]?.attempts).toBeGreaterThanOrEqual(1);
        expect(outboxTrasFallo.rows[0]?.last_error).toBe('No se pudo enviar el enlace de contraseña; detalle sensible omitido.');
        expect(outboxTrasFallo.rows[0]?.token).toBeTruthy();

        // Reintento exitoso hacia MailHog real
        await db.query(
          `UPDATE outbox SET next_attempt_at = now() - interval '2 seconds' WHERE id = $1`,
          [outboxTrasFallo.rows[0]!.id],
        );
        await crearOutboxWorkerParaUsuario(nuevoUserId).procesar();

        const enviado = await db.query<{ status: string; token: string | null }>(
          "SELECT status, payload->>'token' AS token FROM outbox WHERE id = $1", [outboxTrasFallo.rows[0]!.id],
        );
        expect(enviado.rows[0]).toEqual({ status: 'SENT', token: null });

        const correos = await buscarCorreosMailHogPara(emailNuevo);
        expect(correos.length).toBeGreaterThanOrEqual(1);
        const tokenInicial = outboxTrasFallo.rows[0]!.token;
        // MailHog expone el cuerpo MIME sin decodificar; reconstruir enlaces partidos por quoted-printable.
        const cuerpoCorreo = (correos[0]?.Content?.Body ?? '')
          .replace(/=\r?\n/gu, '')
          .replace(/=([0-9A-F]{2})/giu, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
        expect(cuerpoCorreo).toContain(tokenInicial);
        const enlaceTexto = cuerpoCorreo.match(/https?:\/\/[^\s]+/u)?.[0];
        expect(enlaceTexto).toBeDefined();
        const enlace = new URL(enlaceTexto!);
        const origenConfigurado = app.get<ConfigService<Env, true>>(ConfigService).get('WEB_PUBLIC_ORIGIN', { infer: true });
        expect(enlace.origin).toBe(new URL(origenConfigurado).origin);
        expect(enlace.pathname).toBe('/reset-password');
        expect(enlace.search).toBe('');
        expect(new URLSearchParams(enlace.hash.slice(1)).get('token')).toBe(tokenInicial);

        // 5. Verificar caducidad (410) si el token expira antes de usarse
        await db.query(
          `UPDATE password_reset_tokens SET expires_at = now() - interval '1 minute'
            WHERE user_id = $1 AND used_at IS NULL`,
          [nuevoUserId],
        );
        const publicAgent = request.agent(app.getHttpServer());
        const publicCsrf = await obtenerCsrf(publicAgent);
        await publicAgent
          .post(`${PREFIJO}/auth/password/reset`)
          .set('X-CSRF-Token', publicCsrf)
          .send({ token: tokenInicial, newPassword: 'ClaveSeguraLab#2026!' })
          .expect(410);

        // 6. Solicitar nuevo enlace sobre la cuenta ya ACTIVA, establecer contraseña, comprobar uso único (410) e iniciar sesión
        await publicAgent
          .post(`${PREFIJO}/auth/password/forgot`)
          .set('X-CSRF-Token', publicCsrf)
          .send({ documentType: 'DNI', documentNumber: docNuevo })
          .expect(202);

        const nuevoOutbox = await db.query<{ token: string }>(
          `SELECT payload->>'token' AS token FROM outbox
            WHERE event_type = 'PASSWORD_RESET_REQUESTED' AND payload->>'usuario_id' = $1
            ORDER BY created_at DESC LIMIT 1`,
          [nuevoUserId],
        );
        const tokenVigente = nuevoOutbox.rows[0]!.token;

        const claveDefinitiva = 'ClaveSeguraLab#2026!';
        if (process.env.IDENTITY_BROWSER_TESTS === '1') {
          await crearOutboxWorkerParaUsuario(nuevoUserId).procesar();
          const mensajes = await buscarCorreosMailHogPara(emailNuevo);
          const cuerpos = mensajes.map((m) => (m.Content?.Body ?? '').replace(/=\r?\n/gu, '').replace(/=([0-9A-F]{2})/giu, (_, hex: string) => String.fromCharCode(parseInt(hex, 16))));
          const enlaceReal = cuerpos.find((c) => c.includes(tokenVigente))?.match(/https?:\/\/[^\s]+/u)?.[0];
          expect(enlaceReal).toBeDefined();
          await app.listen(0, '127.0.0.1');
          const webDir = resolve(process.cwd(), '../web');
          const webRequire = createRequire(resolve(webDir, 'package.json'));
          try {
            const result = await promisify(execFile)(process.execPath, [webRequire.resolve('@playwright/test/cli'), 'test', 'first-access.spec.ts'], {
              cwd: webDir, timeout: 90_000,
              env: { ...process.env, E2E_API_TARGET: await app.getUrl(), E2E_FIRST_ACCESS_LINK: enlaceReal!, E2E_FIRST_ACCESS_DOCUMENT: docNuevo, E2E_FIRST_ACCESS_PASSWORD: claveDefinitiva },
            });
            expect(result.stdout).toContain('1 passed');
          } catch (error) {
            // No imprimir variables de entorno ni el enlace con token.
            const failure = error as { stdout?: string; stderr?: string };
            throw new Error(`${failure.stdout ?? ''}\n${failure.stderr ?? ''}`.replaceAll(tokenVigente, '[REDACTADO]'));
          }
        } else await publicAgent
          .post(`${PREFIJO}/auth/password/reset`)
          .set('X-CSRF-Token', publicCsrf)
          .send({ token: tokenVigente, newPassword: claveDefinitiva })
          .expect(204);

        // Uso único estricto: reutilizar el mismo token responde 410 Gone
        await publicAgent
          .post(`${PREFIJO}/auth/password/reset`)
          .set('X-CSRF-Token', publicCsrf)
          .send({ token: tokenVigente, newPassword: 'OtraClaveDistinta#2026!' })
          .expect(410);

        // Inicio de sesión exitoso con su nueva credencial y permisos del rol asignado
        const workerAgent = request.agent(app.getHttpServer());
        const workerCsrf = await obtenerCsrf(workerAgent);
        const loginWorker = await workerAgent
          .post(`${PREFIJO}/auth/login`)
          .set('X-CSRF-Token', workerCsrf)
          .send({
            documentType: 'DNI',
            documentNumber: docNuevo,
            password: claveDefinitiva,
          })
          .expect(200);

        expect(loginWorker.body.user.roles).toEqual(['LABORATORIO']);
        expect(loginWorker.body.user.permissions).toContain('lab_result:write');
        await workerAgent.get(`${PREFIJO}/auth/me`).expect(200);
        await workerAgent.get(`${PREFIJO}/users`).expect(403);
      }, process.env.IDENTITY_BROWSER_TESTS === '1' ? 120_000 : 25_000);
    });

    it('retira el secreto de un enlace vencido sin enviarlo por SMTP', async () => {
      const usuario = await crearCuentaSemilla('LABORATORIO');
      const repo = app.get<OutboxRepository>(OUTBOX_REPOSITORY);
      await repo.enqueue('PASSWORD_RESET_REQUESTED', {
        usuario_id: usuario.id, email: 'expired@example.test', token: 'expired-test-token', expira_en: '2000-01-01T00:00:00Z',
      });
      const smtp = { sendMail: vi.fn() } as unknown as Transporter;
      await crearOutboxWorkerParaUsuario(usuario.id, smtp).procesar();
      expect(smtp.sendMail).not.toHaveBeenCalled();
      const rows = await db.query<{ status: string; token: string | null }>(
        "SELECT status, payload->>'token' AS token FROM outbox WHERE payload->>'usuario_id' = $1", [usuario.id],
      );
      expect(rows.rows).toEqual([{ status: 'FAILED', token: null }]);
    });

    describe('3. Representación, Evidencia Persistida, Trazabilidad y Cero Atribuciones Falsas a RENIEC (Hallazgos C y D)', () => {
      it('persiste y recupera verification_reference, traza actores y auditoría, impide aprobación directa o sin evidencia y no atribuye consultas ficticias a RENIEC', async () => {
        const padre = await crearCuentaSemilla('PACIENTE');
        const intruso = await crearCuentaSemilla('PACIENTE');
        const agenteAdmision = await crearCuentaSemilla('AGENTE_ADMISION');

        // Sembrar paciente menor cuyo legal_guardian_user_id interno apunta al padre:
        // aun así, sin verificador externo real conectado, NO debe auto-activarse ni atribuir a RENIEC.
        const menorId = randomUUID();
        const docMenor = String(Math.floor(10_000_000 + Math.random() * 89_999_999));
        await db.query(
          `INSERT INTO patients (id, user_id, document_type, document_number, first_name, last_name, birth_date, legal_guardian_user_id)
           VALUES ($1, NULL, 'DNI', $2, 'Menor', 'Sintético', '2019-04-15', $3)`,
          [menorId, docMenor, padre.id],
        );
        pacientesCreados.add(menorId);

        // Sembrar también un paciente adulto titular para comprobar rechazo de otorgamiento sin facultad (Escenario 6)
        const titularUser = await crearCuentaSemilla('PACIENTE');
        const adultoPacienteId = randomUUID();
        const docAdulto = String(Math.floor(10_000_000 + Math.random() * 89_999_999));
        await db.query(
          `INSERT INTO patients (id, user_id, document_type, document_number, first_name, last_name, birth_date)
           VALUES ($1, $2, 'DNI', $3, 'Adulto', 'Titular', '1988-08-20')`,
          [adultoPacienteId, titularUser.id, docAdulto],
        );
        pacientesCreados.add(adultoPacienteId);

        const { agent: padreAgent, csrf: padreCsrf } = await autenticar(padre);
        const { agent: intrusoAgent, csrf: intrusoCsrf } = await autenticar(intruso);
        const { agent: admisionAgent, csrf: admisionCsrf } = await autenticar(agenteAdmision);

        const inicia = new Date(Date.now() - 60_000).toISOString();
        const termina = new Date(Date.now() + 90 * 24 * 3600_000).toISOString();

        // 1. Intruso sin facultad intenta otorgarse representación sobre adulto -> 403 + ACCESS_DENIED auditado
        await intrusoAgent
          .post(`${PREFIJO}/representations`)
          .set('X-CSRF-Token', intrusoCsrf)
          .send({
            patientId: adultoPacienteId,
            representativeDocumentType: 'DNI',
            representativeDocumentNumber: intruso.documento,
            scopes: ['CITAS'],
            startsAt: inicia,
            endsAt: termina,
          })
          .expect(403);

        // 2. Padre solicita representación de su menor -> queda en PENDIENTE sin falsas atribuciones a RENIEC
        const solRes = await padreAgent
          .post(`${PREFIJO}/representations`)
          .set('X-CSRF-Token', padreCsrf)
          .send({
            patientId: menorId,
            representativeDocumentType: 'DNI',
            representativeDocumentNumber: padre.documento,
            scopes: ['CITAS'],
            startsAt: inicia,
            endsAt: termina,
          })
          .expect(201);

        const repId = String(solRes.body.id);
        representacionesCreadas.add(repId);
        expect(solRes.body.status).toBe('PENDIENTE');
        expect(solRes.body.grantedBy).toBeNull();
        expect(solRes.body.hasEvidence).toBe(false);

        const filaPendiente = await db.query<{
          status: string;
          requested_by: string;
          verification_source: string | null;
          verification_reference: string | null;
        }>(
          `SELECT status, requested_by, verification_source, verification_reference
             FROM representations WHERE id = $1`,
          [repId],
        );
        expect(filaPendiente.rows[0]?.status).toBe('PENDIENTE');
        expect(filaPendiente.rows[0]?.requested_by).toBe(padre.id);
        expect(filaPendiente.rows[0]?.verification_source).toBe(
          'FICHA_INTERNA_SIN_VERIFICACION_EXTERNA',
        );
        expect(filaPendiente.rows[0]?.verification_source ?? '').not.toMatch(
          /RENIEC|PADRON|ACTA-NAC/i,
        );
        expect(filaPendiente.rows[0]?.verification_reference).toBeNull();

        // Mientras está PENDIENTE, no concede acceso a resultados ni citas del menor
        await padreAgent
          .get(`${PREFIJO}/diagnostics/results/patient/${menorId}`)
          .expect(403);

        // 3. Admisión tampoco puede activar directamente desde POST /representations sin aprobar con constancia
        const otroTutor = await crearCuentaSemilla('REPRESENTANTE');
        const solAdmision = await admisionAgent
          .post(`${PREFIJO}/representations`)
          .set('X-CSRF-Token', admisionCsrf)
          .send({
            patientId: menorId,
            representativeDocumentType: 'DNI',
            representativeDocumentNumber: otroTutor.documento,
            scopes: ['CITAS'],
            startsAt: inicia,
            endsAt: termina,
          })
          .expect(201);
        const repRechazableId = String(solAdmision.body.id);
        representacionesCreadas.add(repRechazableId);
        expect(solAdmision.body.status).toBe('PENDIENTE');

        // 4. Rechazo de aprobación sin evidencia (en blanco) y por usuario sin rol AGENTE_ADMISION
        await admisionAgent
          .post(`${PREFIJO}/representations/${repId}/approve`)
          .set('X-CSRF-Token', admisionCsrf)
          .send({
            verificationReference: '    ',
            startsAt: inicia,
            endsAt: termina,
          })
          .expect(422);

        await padreAgent
          .post(`${PREFIJO}/representations/${repId}/approve`)
          .set('X-CSRF-Token', padreCsrf)
          .send({
            verificationReference: 'Constancia ilegítima autodeclarada',
            startsAt: inicia,
            endsAt: termina,
          })
          .expect(403);

        // 5. Aprobación válida por AGENTE_ADMISION: persiste y recupera verification_reference y otorgadoPor
        const constanciaOficial = 'Partida de nacimiento municipal N° 009841 verificada en ventanilla';
        const aprobarRes = await admisionAgent
          .post(`${PREFIJO}/representations/${repId}/approve`)
          .set('X-CSRF-Token', admisionCsrf)
          .send({
            verificationReference: constanciaOficial,
            startsAt: inicia,
            endsAt: termina,
          })
          .expect(200);

        expect(aprobarRes.body.status).toBe('ACTIVA');
        expect(aprobarRes.body.grantedBy).toBe(agenteAdmision.id);
        expect(aprobarRes.body.hasEvidence).toBe(true);

        // Recuperación desde repositorio de dominio y directamente desde PostgreSQL
        const entidadRecuperada = await representacionRepo.findById(repId);
        expect(entidadRecuperada?.referenciaVerificacion).toBe(constanciaOficial);
        expect(entidadRecuperada?.origenVerificacion).toBe('ADMISION_PRESENCIAL');
        expect(entidadRecuperada?.solicitadoPor).toBe(padre.id);
        expect(entidadRecuperada?.otorgadoPor).toBe(agenteAdmision.id);

        const getDetalle = await padreAgent
          .get(`${PREFIJO}/representations/${repId}`)
          .expect(200);
        expect(getDetalle.body.hasEvidence).toBe(true);
        expect(getDetalle.body.scopes).toEqual(['CITAS']);

        // Respeto estricto de alcance: tiene CITAS (200), pero NO tiene RESULTADOS (403)
        await padreAgent
          .get(`${PREFIJO}/appointments?patientId=${menorId}`)
          .expect(200);
        await padreAgent
          .get(`${PREFIJO}/diagnostics/results/patient/${menorId}`)
          .expect(403);

        // 6. Rechazo formal de la otra solicitud pendiente registra rejected_by sin contaminar revoked_by
        const rechazoRes = await admisionAgent
          .post(`${PREFIJO}/representations/${repRechazableId}/reject`)
          .set('X-CSRF-Token', admisionCsrf)
          .send({ reason: 'Tutor no presentó documento sustentatorio vigente.' })
          .expect(200);
        expect(rechazoRes.body.status).toBe('RECHAZADA');
        expect(rechazoRes.body.revokedBy).toBeNull();

        const filaRechazada = await db.query<{
          rejected_by: string | null;
          revoked_by: string | null;
        }>(`SELECT rejected_by, revoked_by FROM representations WHERE id = $1`, [repRechazableId]);
        expect(filaRechazada.rows[0]?.rejected_by).toBe(agenteAdmision.id);
        expect(filaRechazada.rows[0]?.revoked_by).toBeNull();

        // 7. Intento de revocación por intruso no autorizado -> 403 + ACCESS_DENIED registrado sobre repId
        await intrusoAgent
          .post(`${PREFIJO}/representations/${repId}/revoke`)
          .set('X-CSRF-Token', intrusoCsrf)
          .send({ reason: 'Intento malicioso de revocar vínculo ajeno' })
          .expect(403);

        // 8. Revocación inmediata por el titular/padre autorizado: persiste REVOCADA, publica en Redis DB 1 y bloquea el acceso de inmediato
        const revocarRes = await padreAgent
          .post(`${PREFIJO}/representations/${repId}/revoke`)
          .set('X-CSRF-Token', padreCsrf)
          .send({ reason: 'Solicitud de baja por el padre' })
          .expect(200);
        expect(revocarRes.body.status).toBe('REVOCADA');
        expect(revocarRes.body.revokedBy).toBe(padre.id);

        const claveRedis = await redis.exists(`hhrh:revoked:representation:${repId}`);
        expect(claveRedis).toBe(1);

        // Tras revocar, la consulta de citas del representado queda inmediatamente denegada (404 genérico FR-014)
        await padreAgent
          .get(`${PREFIJO}/appointments?patientId=${menorId}`)
          .expect(404);

        // Verificar también el intento denegado de otorgamiento sobre adulto (Escenario 6)
        const denegacionOtorgamiento = await db.query<{ event_type: string; result: string }>(
          `SELECT event_type, result FROM audit_events
            WHERE resource_type = 'REPRESENTATION' AND resource_id = $1 AND actor_user_id = $2`,
          [adultoPacienteId, intruso.id],
        );
        expect(denegacionOtorgamiento.rows[0]).toEqual({
          event_type: 'ACCESS_DENIED',
          result: 'DENIED',
        });

        // Verificar trazabilidad completa en audit_events sobre repId sin cadenas de RENIEC
        const eventosRep = await db.query<{
          event_type: string;
          actor_user_id: string;
          metadata: Record<string, unknown>;
        }>(
          `SELECT event_type, actor_user_id, metadata
             FROM audit_events
            WHERE resource_type = 'REPRESENTATION' AND resource_id = $1
            ORDER BY sequence ASC`,
          [repId],
        );
        expect(eventosRep.rows.map((r) => r.event_type)).toEqual([
          'REPRESENTATION_REQUESTED',
          'REPRESENTATION_APPROVED',
          'ACCESS_DENIED',
          'REPRESENTATION_REVOKED',
        ]);
        const eventoAprobado = eventosRep.rows.find(
          (r) => r.event_type === 'REPRESENTATION_APPROVED',
        );
        expect(eventoAprobado?.actor_user_id).toBe(agenteAdmision.id);
        expect(eventoAprobado?.metadata.verificationReference).toBe(constanciaOficial);
        expect(JSON.stringify(eventosRep.rows)).not.toMatch(/RENIEC|PADRON|ACTA-NAC/i);
      }, 25_000);
    });
  },
);
