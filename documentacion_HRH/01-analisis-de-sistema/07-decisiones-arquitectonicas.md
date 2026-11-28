# Decisiones arquitectónicas

> [!NOTE]
> **Historial y Trazabilidad de ADRs:**  
> Las decisiones `ADR-001` a `ADR-009` corresponden al análisis de la **Fase 01** y fueron ratificadas/actualizadas mediante los ADRs formales a partir de la consolidación SDD en [`documentacion_HRH/02-arquitectura-software/adrs/`](../02-arquitectura-software/adrs):
> * **ADR-010:** Rechazo de Angular y Adopción Definitiva de React 19 + Radix UI + Vite.
> * **ADR-011:** Enmienda Constitucional — Auditoría de Informes, HTTPS Estricto y Prohibición de Web Storage para JWT.
> * **ADR-012:** Adopción de NestJS (Fastify) y Sustitución Definitiva de Spring Boot (Supera y reemplaza al ADR-002 preliminar).

| ID | Decisión arquitectónica | Driver relacionado | Justificación | Resultado Definitivo (Stack Vigente) |
|---|---|---|---|---|
| ADR-001 | Monolito modular + workers | DA01 – Rendimiento; DA06 – Mantenibilidad | Mantener integridad transaccional simple y facilitar desarrollo y evolución controlada. El volumen esperado no obliga a microservicios. | Backend monolítico organizado en módulos: Identidad, Citas, Laboratorio, Imágenes, Notificaciones, Auditoría, Administración. Workers para tareas asíncronas. |
| ADR-002 / ADR-012 | NestJS (Fastify) + Clean Architecture | DA06 – Mantenibilidad | Monorepo TypeScript integral con alto rendimiento I/O y delimitación estricta de módulos con `.dependency-cruiser.cjs`. Supera a Spring Boot. | Módulos NestJS desacoplados con Dominio en TypeScript puro (sin decoradores ni dependencias de framework). |
| ADR-003 | Clean Architecture en TypeScript | DA06 – Mantenibilidad | Separar las reglas del negocio de los detalles tecnológicos (frameworks, ORMs, BD, servicios externos). | Capas de Dominio (TS puro), Aplicación (casos de uso), Infraestructura (Drizzle ORM, S3) y Presentación (controladores NestJS). |
| ADR-004 | PostgreSQL 16 + Drizzle ORM | DA02 – Integridad | Coordinar intentos con un candado temporal en Redis 7. | Un índice único parcial en PostgreSQL impide que dos citas ocupen el mismo médico y hora. Las citas canceladas quedan fuera del índice. |
| ADR-005 / ADR-011 | Autorización por objeto, RBAC y JWT en HttpOnly | DA03 – Seguridad | Proteger datos de pacientes verificando permisos sobre cada recurso en SQL y registrando acciones sensibles sin fugas por XSS. | NestJS Guards (`AuthGuard`, `RolesGuard`, `ObjectOwnerGuard`), cookies `HttpOnly; SameSite=Strict; Secure` y RFC 7807. |
| ADR-006 | Documentos privados en MinIO S3 | DA04 – Documentos | Mantener PDFs e imágenes diagnósticas fuera de PostgreSQL para no degradar el rendimiento de la base de datos. | Para descargar desde el portal, la API verifica publicación y titularidad o representación vigente con alcance de resultados antes de emitir una URL prefirmada de 15 minutos. |
| ADR-007 | Transactional Outbox Pattern | DA05 – Confiabilidad | Las fallas del servicio de correo o SMTP no deben interrumpir o revertir operaciones médicas ya confirmadas en BD. | Tabla transaccional `outbox` en PostgreSQL con worker en segundo plano y reintentos exponenciales hacia MailHog/SMTP. |
| ADR-008 | REST / OpenAPI 3.0 con contratos Zod | DA03 – Seguridad; DA06 – Mantenibilidad | Interfaces bien definidas, sincronizadas entre cliente y servidor con validación estricta en runtime. | Paquete `@hhrh/contracts` exportando esquemas Zod compartidos y OpenAPI 3.0 generado automáticamente. |
| ADR-009 | Pruebas automatizadas y observabilidad | DA01 – Rendimiento | Cobertura en dominio (Vitest), pruebas de accesibilidad WCAG 2.2 AA (axe + Playwright) y logging estructurado. | Vitest Workspace, Playwright, Pino Logger con request-id y k6 para pruebas de carga. |
| ADR-010 | React 19 + Radix UI + Tokens Propios | DA07 – Accesibilidad | Interfaz accesible (WCAG 2.2 AA), cero dependencias de estilos prefabricados y sincronización de estado con TanStack Query v5. | Frontend artesanal con diseño institucional de Las Mercedes, primitivas headless accesibles y tipado estricto. |
