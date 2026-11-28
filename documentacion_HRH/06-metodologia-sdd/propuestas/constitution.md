# Constitución del sistema de citas y entrega de resultados

**Hospital Regional Docente de Las Mercedes · IS-488, Arquitectura de Software · UNSCH**

**Versión propuesta 1.2.0 · 15 de noviembre de 2026 · Pendiente de ratificación por Jhony Alberto Sulca Mendoza.** La versión operativa es la [1.1.0 de Spec Kit](../../../.specify/memory/constitution.md), ratificada el 7 de noviembre de 2026. El [ADR-013](../../02-arquitectura-software/adrs/ADR-013-propuesta-constitucion-sdd.md) registra los cambios propuestos.

## I. Propósito y alcance

El sistema debe permitir gestionar citas ambulatorias y entregar resultados de laboratorio e imágenes a pacientes y representantes autorizados. Admisión mantiene el canal presencial. La definición del alcance parte de los [requisitos RF01–RF13](../../01-analisis-de-sistema/03-requisitos-funcionales.md) y las [restricciones del proyecto](../../01-analisis-de-sistema/05-restricciones.md). La integridad de las citas y la confidencialidad del paciente tienen prioridad sobre el rendimiento. Se mantiene RC03 sobre protección de datos personales y la referencia del proyecto a la Ley N.º 29733. RC07 permite emplear integraciones simuladas en esta versión. El registro de una orden o resultado debe servir a esos recorridos. Una historia clínica integral, el diagnóstico automático y una plataforma PACS/DICOM completa quedan fuera del alcance definido.

## II. Arquitectura y decisiones compartidas

El backend adopta el estilo **monolito modular con workers**. Dentro de cada módulo, **Clean Architecture** organiza el dominio, la aplicación, la presentación y la infraestructura. El dominio contiene entidades y reglas en TypeScript puro. Los casos de uso viven en aplicación y dependen del dominio y de puertos. Los adaptadores implementan esos puertos. Los controladores reciben solicitudes y delegan en los casos de uso.

| Área | Decisión |
|---|---|
| Portal web | React 19, Vite, TypeScript estricto, Radix UI, tokens CSS institucionales, Motion y TanStack Query v5. |
| API y contratos | NestJS con Fastify. OpenAPI 3.0 describe las operaciones y Zod valida los datos que cruzan las interfaces en el paquete compartido de contratos. |
| Persistencia | PostgreSQL 16 y Drizzle ORM. Las reglas de integridad que afectan a varias solicitudes se protegen en la base de datos. |
| Concurrencia | Redis 7 coordina los intentos sobre un cupo mediante un candado con token y expiración. PostgreSQL garantiza la unicidad. |
| Archivos y mensajería | MinIO compatible con S3 para PDF e imágenes. Transactional Outbox y workers para notificaciones asíncronas. |
| Ampliación futura | La funcionalidad 007 podrá proponer RAG y pgvector mediante su propia especificación. Las entregas de citas y resultados son independientes de esa ampliación. |

## III. Reglas del proyecto

Se conservan los números de las diez reglas para que las referencias existentes en los planes sigan siendo identificables. Las restricciones de tecnología y los controles de lint, límites de dependencias y accesibilidad de las secciones 2 y 5 de la versión 1.1.0 se mantienen, con las enmiendas expresas del ADR-013. Esos controles se evalúan en la entrega de cada funcionalidad.

1. **Desarrollo por especificación.** Cada cambio funcional deriva de una historia y un criterio de aceptación aprobados. Su implementación se registra en una tarea identificable.
2. **Diseño institucional.** Las pantallas siguen los diseños aprobados en Figma proporcionados por el director. La revisión visual contrasta las pantallas con esos diseños. Los componentes utilizan los tokens del hospital y primitivas accesibles de Radix UI.
3. **Independencia del dominio.** El dominio se prueba sin servidor HTTP, conexión a base de datos ni decoradores de framework. Las dependencias apuntan hacia el dominio.
4. **Integridad de los cupos.** Dos solicitudes concurrentes para un mismo médico y hora pueden producir como máximo una reserva activa. PostgreSQL aplica un índice único parcial sobre las citas que ocupan el cupo, incluso si el candado Redis expira. La cancelación libera el cupo. La asignación del cupo se confirma en una transacción con aislamiento serializable, según el principio V de la versión 1.1.0. El plan debe contemplar los conflictos de serialización.
5. **Accesibilidad.** El portal debe cumplir WCAG 2.2 AA. Todas las interacciones deben funcionar con teclado, etiquetas y foco perceptibles, y controles HTML semánticos. Los diálogos gestionan y restituyen el foco.
6. **Resultados privados.** PostgreSQL conserva los metadatos y la asociación con el paciente. MinIO almacena los archivos en privado. Para descargar desde el portal, la API verifica publicación y titularidad o representación vigente con alcance de resultados. Después emite una URL para descargar ese objeto, con vigencia máxima de 15 minutos. La revocación impide emitir nuevos enlaces. El diseño de entrega debe resolver y verificar el acceso mediante un enlace emitido antes de la revocación, conforme a RF13.
7. **Contratos y tipos.** Antes de implementar una operación o la pantalla que la consume se definen su contrato y los esquemas de sus entradas, salidas y errores. Web y API utilizan TypeScript estricto y esquemas compartidos. Se mantiene la prohibición de usar el tipo `any`.
8. **Consultas del portal.** TanStack Query gestiona las consultas asíncronas con soporte de cancelación mediante `AbortSignal`. La pantalla distingue carga, resultado vacío y error, y usa el indicador de carga de tipo *skeleton* previsto en la regla 8.
9. **Privacidad y auditoría.** La autorización exige verificar el rol y el permiso sobre el recurso solicitado. Un administrador técnico carece de acceso clínico por el solo hecho de administrar el sistema. En producción se exige HTTPS y HSTS. Los JWT se transportan en cookies con `HttpOnly`, `Secure`, `SameSite=Strict` y `Path=/api`. Se excluye el almacenamiento de tokens o datos médicos en Web Storage. La auditoría cubre los accesos y las modificaciones relevantes de RF12. Cada transición de un informe registra el usuario, la hora UTC, la IP de origen y los estados anterior y nuevo en la auditoría de solo inserción. Una futura función de IA debe desidentificar los datos antes de su procesamiento y filtrar por paciente autorizado.
10. **Notificación recuperable.** En las operaciones que requieren notificación según RF10, la operación de negocio y su evento de notificación se guardan en la misma transacción. El worker reintenta entregas pendientes cuando se recupera el servicio de correo. Una interrupción de SMTP conserva tanto la cita confirmada como el aviso pendiente.

## IV. Ciclo SDD y compuertas

La constitución rige el proyecto. Cada funcionalidad comienza por su especificación. El director decide el alcance, el arquitecto revisa el diseño y el implementador ejecuta las tareas autorizadas.

| Compuerta | Trabajo y evidencia de salida |
|---|---|
| **1 · Especificar y aclarar** | En `spec.md` se identifican actores, requisitos de origen, alcance, exclusiones y escenarios observables en formato Dado/Cuando/Entonces. Las respuestas de clarificación se incorporan al mismo documento. Se verifica el alcance con `checklists/requirements.md` y el director lo aprueba antes del plan. |
| **2 · Aprobar el plan** | `plan.md` describe cómo satisfacer los criterios y enlaza contratos, modelo de datos y decisiones aplicables. El arquitecto comprueba la conformidad con la constitución y registra la aprobación con el formato vigente `Aprobado por Antigravity: YYYY-MM-DD`. El director aprueba el plan antes del desglose en tareas. |
| **3 · Desglosar y analizar** | Cada tarea de `tasks.md` tiene un ID estable, una frase ejecutable, ruta y dependencias identificables. Antes de implementar se contrasta especificación, plan y tareas mediante el análisis de consistencia. La autorización identifica el bloque que se puede ejecutar. |
| **4 · Implementar y verificar** | Se registra el resultado de las pruebas vinculadas a los criterios, las verificaciones de tipos, lint y dependencias, la cobertura mínima del 80 % en dominio y la accesibilidad por teclado de las pantallas afectadas. Para criterios de integración se identifica el escenario ejecutado y su resultado. Se ejecutan los escenarios aplicables de `quickstart.md`. Toda prueba omitida se registra como pendiente. |

Un cambio de alcance vuelve a la especificación. Una vez acordado se ajustan el plan, las tareas y las pruebas afectadas. Las tareas sustituidas conservan su referencia histórica. Una autorización para avanzar con una prueba pendiente identifica el trabajo autorizado y la verificación que falta para cerrar la entrega.

## V. Secuencia y gobernanza

Se conserva el orden del catálogo establecido en la versión 1.1.0: 001 identidad y acceso, 002 citas, 003 programación médica, 004 carga de resultados, 005 validación médica, 006 entrega segura y 007 asistente RAG como ampliación futura. La descarga de la funcionalidad 006 corresponde a HU03 y RF09 en el catálogo de requisitos.

La constitución ratificada se conserva en `.specify/memory/constitution.md`. Al ratificar esta propuesta, la guía académica deberá enlazar la versión operativa. Los registros de decisiones arquitectónicas explican el motivo de cada enmienda y las especificaciones desarrollan los requisitos de cada funcionalidad.

Toda enmienda identifica el cambio, la versión afectada y las consecuencias para planes vigentes. Jhony Alberto Sulca Mendoza autoriza expresamente su ratificación. Se registra la fecha efectiva antes de promover la propuesta al archivo operativo. La ratificación de la constitución y la aprobación de una funcionalidad son decisiones independientes.
