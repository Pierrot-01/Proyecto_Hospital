# Sprint 3 · Integración y despliegue

> **Proyecto:** Portal del Hospital Regional de Ayacucho "Miguel Ángel Mariscal Llerena" (HRA)
> **Plataforma:** [Railway](https://railway.com) (proyecto `radiant-love`, entorno `production`)
> **URL pública:** https://proyectohospital-production.up.railway.app
> **Repositorio:** https://github.com/Pierrot-01/Proyecto_Hospital

---

## 1. Resumen

El sistema se despliega en **Railway** como un proyecto con cinco servicios. El portal se
comunica con PostgreSQL y Redis por la red privada de la plataforma, y con MinIO por HTTPS:

| Componente | Servicio en Railway | Tecnología | Rol |
|---|---|---|---|
| **Portal HRA** (`Proyecto_Hospital`) | Servicio desde GitHub (`web_HRH/Dockerfile`) | Node 22 · NestJS 10 (Fastify) + React 19 (Vite) | API REST `/api/v1` y web (SPA) en **una sola URL** |
| **PostgreSQL** (`pgvector`) | Plantilla *pgvector* | PostgreSQL 18 + `vector` 0.8, `citext`, `pgcrypto` | Datos clínicos, citas, auditoría y embeddings del asistente |
| **Redis** (`Redis`) | Base de datos *Redis* | Redis | Sesiones, limitador de intentos de login y rate limit |
| **MinIO** (`Bucket` + `Console`) | Plantilla oficial *MinIO* | MinIO (API S3) y su consola web | Informes PDF e imágenes diagnósticas (URLs firmadas de 15 min) |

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
        PG[("PostgreSQL 18<br>+ pgvector")]
        RD[("Redis")]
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
| `WEB_PUBLIC_ORIGIN` | `https://proyectohospital-production.up.railway.app` |
| `COOKIE_DOMAIN` | `proyectohospital-production.up.railway.app` |
| `COOKIE_SECURE` | `true` |
| `DATABASE_URL` | `${{pgvector.DATABASE_URL_PRIVATE}}` (red privada) |
| `REDIS_URL` | `${{Redis.REDIS_URL}}` (red privada) |
| `MINIO_ENDPOINT` / `MINIO_PORT` / `MINIO_USE_SSL` | `${{Bucket.RAILWAY_PUBLIC_DOMAIN}}`, `443`, `true` |
| `MINIO_ACCESS_KEY` / `MINIO_SECRET_KEY` | `${{Bucket.MINIO_ROOT_USER}}` / `${{Bucket.MINIO_ROOT_PASSWORD}}` |
| `STORAGE_PUBLIC_ORIGIN` | `https://${{Bucket.RAILWAY_PUBLIC_DOMAIN}}` (se agrega a la CSP) |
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

### Carga de datos de demostración

La base de datos y los archivos de demostración se migraron desde el entorno local:

1. `pg_dump -Fc` de la base local y `pg_restore --no-owner --no-acl` sobre `DATABASE_URL`
   pública de Railway (incluye la tabla `_migrations`, así el arranque no repite migraciones).
2. Copia de los objetos de MinIO local al servicio `Bucket` con el cliente `minio` de Node.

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
