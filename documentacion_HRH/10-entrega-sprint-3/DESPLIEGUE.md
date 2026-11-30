# Sprint 3 · Integración y despliegue

> **Proyecto:** Portal del Hospital Regional de Ayacucho "Miguel Ángel Mariscal Llerena" (HRA)
> **Plataforma:** [Railway](https://railway.com) · **URL pública:** _se completa al desplegar_
> **Repositorio:** https://github.com/Pierrot-01/Proyecto_Hospital

---

## 1. Resumen

El sistema se despliega en **Railway** como un proyecto con cuatro servicios que se comunican
por la red privada de la plataforma:

| Componente | Servicio en Railway | Tecnología | Rol |
|---|---|---|---|
| **Portal HRA** | Servicio desde GitHub (`web_HRH/Dockerfile`) | Node 22 · NestJS 10 (Fastify) + React 19 (Vite) | API REST `/api/v1` y web (SPA) en **una sola URL** |
| **PostgreSQL** | Plantilla *pgvector* | PostgreSQL 16 + `vector`, `citext`, `pgcrypto` | Datos clínicos, citas, auditoría y embeddings del asistente |
| **Redis** | Plantilla *Redis* | Redis 7 | Sesiones, limitador de intentos de login y rate limit |
| **MinIO** | Plantilla *MinIO* | MinIO (API S3) | Informes PDF e imágenes diagnósticas (URLs firmadas de 15 min) |

La web se sirve desde el mismo proceso del API (`@fastify/static`). Así, navegador y API
comparten origen: las cookies de sesión (`HttpOnly`, `Secure`, `SameSite=Strict`) y la
protección CSRF funcionan sin CORS.

## 2. Diagrama C4 · vista de despliegue

```mermaid
flowchart LR
    U["Usuario<br>(paciente, personal, médico)"] -->|HTTPS| EDGE

    subgraph RAILWAY["Railway · proyecto hra-portal"]
        EDGE["Dominio público<br>*.up.railway.app<br>(TLS de Railway)"]
        subgraph APP["Servicio: portal-hra (Docker)"]
            WEB["Web SPA<br>React 19 · Vite<br>(archivos estáticos)"]
            API["API REST /api/v1<br>NestJS 10 · Fastify"]
        end
        PG[("PostgreSQL 16<br>+ pgvector")]
        RD[("Redis 7")]
        MN[("MinIO<br>API S3")]
        EDGE --> WEB
        EDGE --> API
        API -->|"SQL (red privada)"| PG
        API -->|"RESP (red privada)"| RD
        API -->|"S3 HTTPS"| MN
    end

    U -.->|"URL firmada 15 min<br>(PDF / imágenes)"| MN
```

## 3. Configuración (variables de entorno del servicio `portal-hra`)

Los valores secretos se generan al desplegar y se guardan solo en Railway; nunca en el
repositorio. El API **se niega a arrancar en producción** si detecta secretos de desarrollo,
cookies sin `Secure` o un origen público sin HTTPS.

| Variable | Valor en Railway |
|---|---|
| `NODE_ENV` | `production` |
| `WEB_PUBLIC_ORIGIN` | `https://<dominio-del-servicio>` |
| `COOKIE_DOMAIN` | `<dominio-del-servicio>` |
| `COOKIE_SECURE` | `true` |
| `DATABASE_URL` | Referencia a la variable de PostgreSQL |
| `REDIS_URL` | Referencia a la variable de Redis |
| `MINIO_ENDPOINT` / `MINIO_PORT` / `MINIO_USE_SSL` | Dominio público de MinIO, `443`, `true` |
| `MINIO_ACCESS_KEY` / `MINIO_SECRET_KEY` | Credenciales de MinIO |
| `STORAGE_PUBLIC_ORIGIN` | `https://<dominio-de-minio>` (se agrega a la CSP) |
| `JWT_ACCESS_SECRET`, `CSRF_SECRET`, `CLINICAL_HMAC_SECRET` | Aleatorios de 48+ caracteres |
| `JWT_ISSUER` / `JWT_AUDIENCE` | `hra-portal` / `hra-portal-web` |
| `SMTP_FROM` | `no-reply@hra-portal.local` |

## 4. Procedimiento de integración y despliegue

1. **Integración continua (GitHub Actions):** cada *push* ejecuta `typecheck`, `lint`,
   pruebas unitarias, `depcruise` y `openapi:check` (`.github/workflows/ci.yml`).
2. **Construcción:** Railway detecta `web_HRH/railway.json` y construye `web_HRH/Dockerfile`
   (multietapa): instala con `pnpm`, compila contratos, web y API, y deja solo dependencias
   de producción.
3. **Arranque:** el contenedor aplica las migraciones pendientes
   (`dist/shared/database/migrate.js`, idempotentes con bloqueo consultivo) y arranca el API.
4. **Verificación de salud:** Railway consulta `GET /api/v1/health`, que comprueba
   PostgreSQL, Redis y MinIO. Si algo falla, el despliegue no se publica.
5. **Despliegue continuo:** cada *push* a la rama configurada vuelve a desplegar.

### Reproducir el despliegue desde cero

1. Crear un proyecto en Railway y agregar las plantillas **pgvector**, **Redis** y **MinIO**.
2. Agregar un servicio desde el repositorio de GitHub con **Root Directory** `web_HRH`.
3. Configurar las variables de la sección 3 y generar un dominio público para el servicio y
   para MinIO.
4. Desplegar. Las migraciones crean el esquema y los catálogos (roles, permisos y
   especialidades).

## 5. Verificación

| Prueba | Cómo | Resultado esperado |
|---|---|---|
| Salud de componentes | `GET /api/v1/health` | `database`, `redis` y `storage` en `up` |
| Presentación pública | Abrir `/` | Página del hospital con historia, servicios y normas |
| Flujo integrado | Paciente inicia sesión → reserva cita → ve su comprobante | Cita registrada en PostgreSQL, sesión en Redis |
| Resultados | Radiólogo valida un estudio → paciente lo descarga | Archivo servido desde MinIO con URL firmada |
