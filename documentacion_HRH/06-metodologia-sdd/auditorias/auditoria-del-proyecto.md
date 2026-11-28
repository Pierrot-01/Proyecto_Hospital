# Auditoría del proyecto hospitalario · 15 de noviembre de 2026

## Alcance y criterio

Se revisó la copia de trabajo, incluidos los archivos nuevos que Git aún no sigue. Se tomaron como referencia los 13 requisitos de [análisis del sistema](../../01-analisis-de-sistema/03-requisitos-funcionales.md), las [restricciones](../../01-analisis-de-sistema/05-restricciones.md), las dos especificaciones, los contratos y las rutas registradas. La conformidad con una rúbrica docente externa, los diseños de Figma y las políticas reales del hospital queda sin verificar.

## Del requisito al estado observable

| Requisito | Evidencia y brecha |
|---|---|
| RF01 · Alta y activación | El contrato describe operaciones sobre usuarios. El módulo de identidad registra controladores de autenticación, sesiones, salud, representación y auditoría. Falta el recorrido de admisión para dar de alta al paciente y entregarle sus credenciales. |
| RF02 · Acceso por rol y recurso | Hay autenticación, sesiones y guardas. Las operaciones de citas permiten actuar sobre identificadores aportados por el cliente sin comprobar su relación con el paciente. |
| RF03 · Disponibilidad | Existe la consulta por agenda. Los tres filtros de especialidad de la interfaz envían texto donde el contrato exige un UUID. |
| RF04 · Reserva concurrente | Existe un índice único por médico y hora. El backend acepta horarios fuera de agenda y el correlativo puede colisionar entre reservas de cupos distintos. |
| RF05 · Cambios en la cita | Existe cancelación con regla de anticipación. Falta el flujo de reprogramación. |
| RF06–RF09 · Resultados | El diseño cubre carga de resultados, archivos, validación profesional y entrega segura. La API registra identidad y citas. Falta un recorrido ejecutable de resultados desde el laboratorio hasta el paciente. |
| RF10 · Notificaciones | Existe infraestructura de correo y outbox. La reserva persiste la cita y escribe auditoría sin encolar su confirmación en la misma transacción. |
| RF11 · Administración | Hay tablas, datos iniciales y contratos. Falta exponer el recorrido administrativo para mantener agendas, servicios y permisos desde la aplicación. |
| RF12 · Auditoría | Existen eventos, cadena de hashes y consulta. Una reserva o cancelación puede quedar guardada aunque falle el registro de su evento. |
| RF13 · Representación | Existen creación y revocación. El alta activa el vínculo con el paciente indicado por el cliente sin verificar que quien lo solicita pueda otorgarlo. |

## Hallazgos para corregir, en orden

1. **La API no arranca.** Al inicializar Nest con el compilado local y las variables de ejemplo se reprodujo el error de exportación de `AuditService`. [IdentityModule](../../../web_HRH/apps/api/src/modules/identity/identity.module.ts) registra la clase bajo el token `AUDITORIA_SERVICE` y exporta además la clase como si fuera otro proveedor. Exportar el token registrado y añadir una prueba de arranque.
2. **Un usuario con rol de paciente puede actuar sobre citas ajenas si conoce sus IDs.** El [controlador de citas](../../../web_HRH/apps/api/src/modules/appointments/presentation/controllers/appointments.controller.ts) acepta el paciente indicado para reservar y listar. El ticket recibe únicamente el ID de la cita. La cancelación comprueba rol y plazo, sin verificar titularidad. El controlador también admite al administrador, contrario a la regla del README. Resolver el paciente de la cita en el servidor y probar dos pacientes distintos, un representante vigente y otro revocado.
3. **La solicitud de representación puede conceder acceso a un tercero.** El [caso de uso](../../../web_HRH/apps/api/src/modules/identity/application/use-cases/gestionar-representacion.usecase.ts) crea el vínculo activo y asigna al solicitante como otorgante. Compara además el ID de ficha del paciente con IDs de cuentas de usuario para algunas decisiones. Identificar al titular por la relación de la ficha con su cuenta y verificar autorización, alcance y evidencia antes de activar. Probar también que el titular pueda revocar su vínculo.
4. **Una instalación nueva omite las citas.** El [ejecutor de migraciones](../../../web_HRH/apps/api/src/modules/identity/infrastructure/persistence/migrate.ts) solo recorre el directorio de identidad. La [migración 0007](../../../web_HRH/apps/api/src/modules/appointments/infrastructure/persistence/migrations/0007_appointments_schema.sql) vive en otro. La función de siembra de agendas tampoco está conectada al comando de siembra de identidad. Verificar instalación limpia y segunda ejecución sobre la misma base.
5. **La reserva acepta cupos que el hospital no ofreció.** El [caso de reserva](../../../web_HRH/apps/api/src/modules/appointments/application/use-cases/reservar-cita.usecase.ts) busca un turno del mismo día de semana y asigna un consultorio por defecto si no lo encuentra. No exige que coincidan especialidad del médico, intervalo del turno y hora de inicio de un cupo. Validar contra la agenda al confirmar, incluso si el cliente envía directamente el POST.
6. **Dos reservas válidas pueden disputarse el mismo código.** El [repositorio](../../../web_HRH/apps/api/src/modules/appointments/infrastructure/persistence/cita.drizzle-repository.ts) genera el correlativo con el total de citas más uno. Dos solicitudes para médicos distintos pueden leer el mismo total y chocar contra la restricción única. Usar una secuencia en PostgreSQL y probar concurrencia tanto entre cupos distintos como sobre el mismo cupo.
7. **La cita y su auditoría pueden quedar inconsistentes.** Reserva y cancelación guardan primero la cita y luego registran el evento. Un fallo en ese intervalo deja la operación aplicada aunque el usuario reciba error. Probar un fallo inducido y guardar cita, auditoría y evento de notificación bajo una transacción coherente.
8. **La búsqueda por especialidad falla desde la web.** La [pantalla de reserva](../../../web_HRH/apps/web/src/features/appointments/pages/book-appointment-page.tsx) envía `cardio`, `pediatria` o `med_gen`. El [contrato de disponibilidad](../../../web_HRH/packages/contracts/src/appointments/availability.contract.ts) exige UUID. La pantalla usa una lista vacía cuando no hay datos y no muestra el error de consulta. Cargar el catálogo real y distinguir el fallo de una búsqueda válida sin cupos.
9. **La verificación publicada sobrestima la cobertura.** OpenAPI anuncia administración de usuarios, aprobación, rechazo y evidencia de representación que los controladores registrados no ofrecen. El validador OpenAPI revisa la estructura del YAML, sin contrastarla con las rutas de Nest. El único E2E web comprueba login y se omite sin credenciales. CI pide pnpm 9 mientras el proyecto declara 11.9.0. Alinear versiones y probar los flujos críticos con API, navegador y datos de prueba.

## Qué conservar y qué posponer

- **Conservar** análisis, C4, decisiones arquitectónicas, identidad, representación, auditoría y control de concurrencia. Permiten explicar quién puede ver un resultado y cómo se evita que dos pacientes ocupen el mismo cupo. MinIO tiene una aplicación directa en RF07 y RF09.
- **Posponer el asistente RAG**, la vectorización y la interpretación de informes. Aparecen en la hoja de ruta y en investigación, pero ninguno de RF01–RF13 exige esas capacidades. La consulta y descarga segura de resultados sí están pedidas.
- **Tratar como propuestas** el límite de dos citas, la cuota por canal y el aseguramiento en el ticket hasta identificar quién los aprobó y qué escenario los exige. RC08 exige mantener atención presencial. Por sí sola no fija una cuota de cupos. La reprogramación y las notificaciones sí tienen respaldo explícito en RF05 y RF10.
- **Consolidar el estado** en un solo tablero. README_FIRST sitúa el proyecto en definición del stack, README declara identidad cerrada y la lista de tareas de citas marca la interfaz completa pese a la compuerta Figma pendiente. Separar implementación, prueba de integración y aprobación visual. Conservar decisiones históricas y materiales de estudio como referencia.
- **Revisar los entregables académicos antes de consolidar la limpieza.** Git muestra eliminaciones preparadas del Word de arquitectura, la presentación final, imágenes y sustentación, además de borradores y un prototipo Angular. El prototipo corresponde a una tecnología descartada. La vigencia de los entregables finales depende de la rúbrica y de que exista una copia entregable.

## Verificación realizada

Vitest pasó 64 pruebas y omitió 14 de integración. TypeScript aceptó API, web y contratos. Dependency Cruiser no encontró infracciones en sus reglas configuradas sobre 167 módulos y 616 dependencias. ESLint devolvió 19 errores y una advertencia. El motor Linux de Docker Desktop no estaba disponible. La inicialización de Nest falló por la exportación indicada en el primer hallazgo. Quedan sin demostrar contra servicios reales el acceso entre pacientes, la reserva concurrente y el recorrido completo en navegador.

## Orden de entrega sugerido

Primero, arrancar el sistema desde una base vacía y cerrar los permisos. Después, demostrar con dos pacientes la consulta de un cupo real, su reserva, el ticket, la cancelación y la reprogramación. Finalmente, completar un único recorrido de resultados con carga, validación, publicación y descarga por el titular. Esos recorridos aportan ejemplos verificables para la sustentación y permiten actualizar los diagramas y el tablero con el comportamiento observado.
