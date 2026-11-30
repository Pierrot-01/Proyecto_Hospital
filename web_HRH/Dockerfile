# syntax=docker/dockerfile:1
# Imagen de despliegue del portal HRA: compila contratos, web (React/Vite) y API (NestJS)
# y ejecuta el API sirviendo también la web, en una sola URL.

ARG NODE_VERSION=22.18.0

# ---------------------------------------------------------------- Compilación
FROM node:${NODE_VERSION}-bookworm-slim AS build
WORKDIR /app
ENV CI=true
RUN corepack enable && corepack prepare pnpm@11.9.0 --activate

# Dependencias primero, para aprovechar la caché de capas.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/contracts/package.json packages/contracts/
RUN pnpm install --frozen-lockfile

COPY . .
RUN pnpm --filter @hhrh/contracts build \
 && pnpm --filter @hhrh/web build \
 && pnpm --filter @hhrh/api build

# Solo dependencias de producción para la imagen final.
RUN pnpm install --frozen-lockfile --prod

# ------------------------------------------------------------------ Ejecución
FROM node:${NODE_VERSION}-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    WEB_DIST_DIR=/app/apps/web/dist

COPY --from=build --chown=node:node /app/package.json ./
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/packages/contracts/package.json ./packages/contracts/
COPY --from=build --chown=node:node /app/packages/contracts/dist ./packages/contracts/dist
COPY --from=build --chown=node:node /app/packages/contracts/node_modules ./packages/contracts/node_modules
COPY --from=build --chown=node:node /app/apps/api/package.json ./apps/api/
COPY --from=build --chown=node:node /app/apps/api/dist ./apps/api/dist
COPY --from=build --chown=node:node /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=build --chown=node:node /app/apps/web/dist ./apps/web/dist

USER node
EXPOSE 3000

# Aplica las migraciones pendientes (idempotentes) y arranca el API.
WORKDIR /app/apps/api
CMD ["sh", "-c", "node dist/shared/database/migrate.js && exec node dist/main.js"]
