# Sistema hospitalario HRH

## Organización del repositorio

| Carpeta | Contenido |
|---|---|
| [documentacion_HRH](documentacion_HRH/README.md) | Documentación original numerada, arquitectura, stack, auditorías, evidencias, entregables y referencias. |
| [web_HRH](web_HRH/README.md) | Aplicación completa: frontend, backend, contratos e infraestructura. |
| [specs](specs/) | Especificaciones SDD operativas por funcionalidad. |
| [.specify](.specify/memory/constitution.md) | Constitución y herramientas de Spec Kit. |

La arquitectura conserva el **monolito modular con workers** y la organización interna aprobada; esta separación no modifica módulos, capas ni reglas de negocio.

## Ejecutar la aplicación

Desde la raíz del repositorio, en PowerShell:

```powershell
cd web_HRH
pnpm install --frozen-lockfile
docker compose -f infra/docker-compose.yml up -d
pnpm dev
```

Conserva la configuración local de entorno; los secretos no se versionan. Consulta las especificaciones y las guías de infraestructura antes de inicializar datos.

## Verificaciones

Ejecutar desde `web_HRH/`:

```powershell
pnpm build
pnpm typecheck
pnpm lint
pnpm depcruise
pnpm openapi:check
```

## Documentación y estado

- [Índice documental](documentacion_HRH/README.md)
- [Arquitectura aprobada](documentacion_HRH/02-arquitectura-software/estilo-arquitectonico.md)
- [Constitución SDD](.specify/memory/constitution.md)
- [Auditorías](documentacion_HRH/06-metodologia-sdd/auditorias/)
- [Bitácora](documentacion_HRH/00-contexto-y-aprendizaje/04-bitacora-de-cambios-y-decisiones.md)
- [README anterior archivado](documentacion_HRH/00-contexto-y-aprendizaje/README-historico.md)

RAG sigue pendiente e informes externos están excluidos. Esta reorganización no declara nuevas funcionalidades completas ni preparación para producción.

`specs/`, `.specify/`, `.github/` y las configuraciones de agentes permanecen en la raíz por su función operativa. Los comandos históricos de aplicación que indican la antigua raíz se ejecutan ahora desde `web_HRH/`; las rutas de SDD siguen relativas al repositorio.
