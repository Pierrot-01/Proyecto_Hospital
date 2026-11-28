# Correcciones verificadas — 2026-11-20

Estado: correcciones implementadas y verificadas localmente; integración PostgreSQL pendiente y RAG semántico no cerrado.
Esta revisión rectifica los cierres globales anteriores sin eliminar el historial.

## Alcance y trazabilidad

| Hallazgo | Requisito | Corrección | Evidencia / límite |
| --- | --- | --- | --- |
| Representaciones sin intervalo concedían acceso | Feature 001 FR-016; Feature 006 | `Representacion.estaVigente` rechaza nulos, fechas inválidas e intervalos invertidos; mantiene [inicio, fin). | Cuatro regresiones de descarga de informes y assets; no se genera URL cuando se deniega. |
| Plazo automático de 365 días | Contrato de creación/aprobación de representación | Se retiró `vigenciaDias` y los defaults; activar exige startsAt y endsAt autorizados. Solicitudes pendientes no conceden acceso. | Regresión de activación sin intervalo. Los contratos OpenAPI ya exigen ambas fechas. |
| Bloqueo, cancelación, Outbox y auditoría separados | Feature 003 US4, regla transaccional | `AgendaUnitOfWork` y `AgendaDrizzleUnitOfWork` proporcionan repositorios vinculados a una única transacción. Auditoría usa savepoint sobre esa misma conexión. | Compilación y unitarios; prueba PostgreSQL `agenda-transaction.spec.ts` añadida pero no ejecutada por falta de daemon Docker. |
| Carrera entre reserva y bloqueo | Feature 003 US4 / Feature 002 | Bloqueo y persistencia de reservas comparten advisory lock PostgreSQL por médico; save vuelve a comprobar bloqueo antes de escribir. | Requiere prueba concurrente real antes de cerrar el hallazgo. No acredita atomicidad del flujo completo de reserva y auditoría fuera de este bloqueo. |
| Vectores léxicos presentados como semánticos | Feature 007 RF14 | El repositorio ya no instancia `DeterministicEmbeddingAdapter`; proveedor semántico debe registrarse explícitamente como `EmbeddingGateway`. | Modelo aún no seleccionado/configurado: Feature 007 parcial. No se ha contratado proveedor ni enviado texto a servicios externos. |
| Guías/resoluciones sin respaldo | Feature 007 conocimiento validado | Se retiró el corpus incorporado en código. Migración 0012 añade source_url y source_verified_at; registros existentes quedan sin verificar y excluidos de toda recuperación. Ediciones de documentos invalidan revisión previa. | No se fabricaron aprobaciones; tres regresiones de ausencia de corpus/modelo y umbral. |

## Fuentes solicitadas por el responsable

El usuario indicó como referencia provisional el Hospital Regional de Ayacucho para el asistente. No constituye autorización para renombrar todo el sistema ni para asumir válidas las guías atribuidas previamente a Las Mercedes.

Fuentes públicas localizadas el 2026-11-20:
- Portal institucional: https://www.gob.pe/hrayacucho
- Catálogo documental: https://www.gob.pe/institucion/hrayacucho/normas-y-documentos
- Resolución Directoral 102-2026-HRA: https://www.gob.pe/institucion/hrayacucho/normas-legales/8098826-102-2026-hra (página de aprobación de protocolos de diagnóstico por imágenes).

Estas páginas sirven para localizar documentos; no se han incorporado instrucciones clínicas de sus anexos ni se ha aprobado un corpus. Pendiente: revisar documento completo, origen, versión, alcance y fragmentos; registrar URL y fecha de verificación real. Nunca aprobar masivamente registros existentes basándose solo en sus títulos.

## Validación ejecutada

- `pnpm test`: compilación de contratos, API y web correcta; 187 pruebas aprobadas (181 API + 6 contratos), 44 omitidas (integración).
- `pnpm --filter @hhrh/api typecheck`: correcto.
- `pnpm --filter @hhrh/api typecheck:test`: correcto.
- `pnpm exec eslint apps/api packages/contracts`: sin incidencias.
- `pnpm depcruise`: sin violaciones (231 módulos / 976 dependencias).
- Docker: no se encuentra el pipe dockerDesktopLinuxEngine. Se intentó iniciar Docker Desktop, pero no se obtuvo un daemon disponible. No se aplicaron migraciones ni se borraron bases/volúmenes.

## Ejecución pendiente en entorno aislado

1. Iniciar PostgreSQL 16/pgvector y Redis de prueba, configurar URLs de entorno para una base aislada; no usar producción.
2. Ejecutar `pnpm --filter @hhrh/api db:migrate`, incluyendo 0012_verified_rag_sources.sql.
3. Ejecutar las pruebas con INTEGRATION_TESTS=1, incluida agenda-transaction.spec.ts. Confirmar rollback de auditoría y Outbox.
4. Probar dos conexiones concurrentes reservando y bloqueando el mismo médico/fecha, y verificar ausencia de reservas activas en agenda bloqueada.
5. Seleccionar/configurar modelo semántico aprobado, preparar corpus de Ayacucho verificado y ejecutar recuperación vectorial real con casos semánticos antes de cerrar Feature 007.

## Pendientes que esta entrega no acredita como cerrados

- Integración real, concurrencia y Gates globales.
- RAG semántico productivo e ingestión de fuentes verificadas.
- Hallazgos heredados de filiación/constancias, primer acceso de cuentas y concurrencia del último administrador, que necesitan su propia corrección/verificación. *(Seguimiento 2026-11-26: corregidos y verificados en [verificacion-identidad-001-2026-11-26.md](verificacion-identidad-001-2026-11-26.md); el canal de primera credencial sigue pendiente de decisión.)*
- Atomicidad de otros flujos distintos del bloqueo de agenda.

No se modificó la constitución; no se hicieron commits ni push.
