# Aplicación HRH

Esta carpeta es la raíz del monorepo pnpm. Ejecuta aquí los comandos de instalación, desarrollo y verificación.

- `apps/web/`: frontend React.
- `apps/api/`: backend NestJS/Fastify y módulos existentes.
- `packages/contracts/`: contratos compartidos y OpenAPI.
- `infra/`: Docker Compose y configuración de servicios.

Consulta el [README principal](../README.md), la [documentación](../documentacion_HRH/README.md), las [especificaciones](../specs/) y la [Constitución](../.specify/memory/constitution.md).

```powershell
pnpm install --frozen-lockfile
docker compose -f infra/docker-compose.yml up -d
pnpm dev
```

El archivo `.env` local y las dependencias se trasladaron junto con la aplicación; no se publican secretos ni se reinicializan servicios por esta reorganización.
