# Corrección de distribución de MinIO para desarrollo local

## Evidencia y alcance

El usuario reportó `pull access denied` para `minio/minio:latest` al ejecutar Compose.
La consulta directa de los manifiestos `quay.io/minio/minio:latest` y
`quay.io/minio/minio:RELEASE.2025-09-07T16-13-09Z` devolvió `no such manifest`.
No se atribuye el fallo a credenciales ni se solicita iniciar sesión sin evidencia.

La [publicación oficial RELEASE.2025-10-15T17-29-55Z](https://github.com/minio/minio/releases/tag/RELEASE.2025-10-15T17-29-55Z)
indica instalar desde código fuente y compilar los contenedores. Su `go.mod`
declara Go 1.24.0 y toolchain 1.24.8.

## Trazabilidad SDD

Corrección de infraestructura para el almacenamiento MinIO ya aprobado en la
sección 2 de `.specify/memory/constitution.md` y utilizado por las features
004 y 006. No modifica requisitos funcionales, contratos, proveedor S3 ni la
Constitución. No acredita cierre de estas features ni aprobación productiva.

## Cambios

- `infra/minio/Dockerfile`: compilación de la versión oficial explícita mediante
  Go dentro de Docker; no requiere instalar Go en Windows.
- `infra/docker-compose.yml`: imagen local con política de compilación, sin
  descargar la imagen desaparecida. Healthcheck HTTP de disponibilidad con curl
  instalado en la imagen, en lugar de depender del cliente `mc`.
- Conserva volumen, credenciales locales, puertos y comando del servicio.

## Verificación

- `docker compose -f infra/docker-compose.yml config --quiet`: código 0.
- `docker compose -f infra/docker-compose.yml build minio`: compilación exitosa.
- Arranque de los cuatro servicios: exitoso. PostgreSQL, Redis y MinIO reportan
  `healthy`; MailHog reporta `Up` (no tiene healthcheck definido).
- Consulta dentro del contenedor a `/minio/health/ready`: HTTP 200.

Las pruebas de archivos y de integración del backend siguen pendientes.
Esta solución local conserva una versión histórica explícita: antes de producción
se debe revisar mantenimiento y vulnerabilidades; la compilación no certifica seguridad.
