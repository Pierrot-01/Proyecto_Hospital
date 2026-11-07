# Contexto integral del proyecto HRA

> **Proyecto:** Sistema Web para la Gestión de Citas Médicas y Entrega de Resultados  
> **Caso de estudio:** Hospital Regional Docente de Las Mercedes (HRA)  
> **Autor:** Jhony Alberto Sulca Mendoza  
> **Curso:** Arquitectura de Software (IS-488) · UNSCH  
> **Semestre:** 2026-II  
> **Estado:** análisis, arquitectura, diseño, modelos C4 y prototipo demostrativo  
> **Última consolidación:** 25 de octubre de 2026

## 1. Propósito de este documento

Este archivo concentra el contexto funcional y técnico del proyecto HRA para reutilizarlo en informes, exposiciones, documentación y conversaciones con asistentes de IA. Resume y conecta el contenido de `Docs/`, el prototipo ubicado en `tecnologia/boilerplate-clean-arquitecture/`, los diagramas de `Img/` y la presentación final.

La cadena de razonamiento que guía el trabajo es:

```text
Problemática
    ↓
Actores → Historias de usuario → Requisitos funcionales
                                      ↓
                         Atributos de calidad + Restricciones
                                      ↓
                           Drivers arquitectónicos
                                      ↓
                      Decisiones arquitectónicas (ADR)
                                      ↓
                  Escenarios de calidad y verificación
                                      ↓
          Arquitectura → Diseño → Modelos C4 → Prototipo
```

## 2. Resumen ejecutivo

El proyecto propone una plataforma web para gestionar citas médicas y entregar resultados diagnósticos. El sistema debe evitar la doble asignación de cupos, proteger información clínica, permitir la representación autorizada de pacientes, separar los documentos pesados de la base de datos transaccional y mantener una cita confirmada incluso si falla el servicio de correo.

La arquitectura objetivo es un **monolito modular con workers**, organizado internamente con **Clean Architecture**. La solución prevista usa una SPA en **Angular 18**, un backend objetivo en **Spring Boot 3 + Spring Modulith**, **PostgreSQL 16** para datos transaccionales, **Redis 7** para concurrencia y caché, **MinIO/S3** para documentos, y eventos persistidos para notificaciones asíncronas.

El repositorio incluye actualmente un **prototipo Angular ejecutable** que demuestra entidades, contratos, casos de uso, adaptadores, inyección de dependencias y pruebas de dominio. Este prototipo usa repositorios en memoria y servicios simulados; no constituye todavía la implementación completa del backend objetivo.

### Cifras del análisis

| Artefacto | Cantidad |
|---|---:|
| Actores | 11 |
| Historias de usuario | 13 |
| Requisitos funcionales | 13 |
| Atributos de calidad | 9 |
| Restricciones | 8 |
| Drivers arquitectónicos | 7 |
| Decisiones arquitectónicas | 9 |
| Escenarios de calidad | 9 |

## 3. Problemática

El hospital necesita gestionar citas y resultados clínicos con control de cupos, permisos por paciente, validación profesional y continuidad ante fallas externas.

Los problemas principales son:

- **Cupos disputados:** dos o más pacientes pueden intentar reservar el mismo horario simultáneamente.
- **Datos sensibles:** las citas, identidades y resultados diagnósticos requieren autenticación, autorización específica por recurso y auditoría.
- **Validación clínica:** los resultados no deben publicarse antes de la revisión de un profesional autorizado.
- **Servicios externos falibles:** una caída del correo, RENIEC u otro servicio externo no debe corromper ni revertir una operación principal ya confirmada.
- **Archivos pesados:** los PDF y las imágenes no deben degradar la base de datos transaccional.
- **Evolución del sistema:** las funciones deben cambiar sin afectar módulos no relacionados.
- **Brecha digital:** debe mantenerse la atención presencial para pacientes sin conectividad.

## 4. Objetivo y alcance

### Objetivo general

Diseñar una arquitectura de software mantenible, segura y verificable para gestionar citas médicas y entregar resultados diagnósticos del Hospital Regional Docente de Las Mercedes.

### Incluido en el alcance

- Registro y activación de pacientes.
- Consulta de disponibilidad por especialidad, profesional y fecha.
- Reserva, reprogramación y cancelación de citas.
- Prevención de doble reserva concurrente.
- Registro de solicitudes y resultados de laboratorio.
- Asociación de informes PDF e imágenes representativas a estudios.
- Validación profesional previa a la publicación.
- Consulta y descarga segura de resultados publicados.
- Notificaciones de citas y resultados.
- Administración de especialidades, profesionales, horarios, roles y permisos.
- Auditoría de accesos y cambios relevantes.
- Representación autorizada y revocable de pacientes.

### Fuera del alcance actual

- Historia clínica electrónica integral.
- Diagnóstico médico automático.
- Integración PACS/DICOM completa.
- Integraciones reales obligatorias con RENIEC, SIS o HIS en esta versión.
- Procesamiento de pagos en línea.

## 5. Actores

| Código | Actor | Necesidad principal |
|---|---|---|
| **ACT-01** | **Paciente** | Consultar disponibilidad, reservar, reprogramar y cancelar citas; consultar y descargar resultados publicados; recibir notificaciones. |
| **ACT-02** | **Representante autorizado** | Actuar en nombre de un paciente con permisos verificables, sin compartir credenciales. |
| **ACT-03** | **Agente de admisión** | Registrar y activar pacientes, gestionar citas presenciales y realizar búsquedas. |
| **ACT-04** | **Personal de laboratorio** | Registrar resultados clínicos y enviarlos a validación profesional. |
| **ACT-05** | **Personal de imágenes** | Registrar estudios y asociar informes PDF e imágenes permitidas. |
| **ACT-06** | **Profesional validador** | Aprobar o rechazar informes antes de su publicación al paciente. |
| **ACT-07** | **Profesional médico** | Consultar citas y resultados relacionados con la atención del paciente. |
| **ACT-08** | **Administrador** | Configurar especialidades, profesionales, horarios, cuentas, roles y permisos. |
| **ACT-09** | **Auditor autorizado** | Consultar trazas de accesos, modificaciones e incidentes según sus privilegios. |
| **ACT-10** | **Servicio de correo** | Enviar confirmaciones de citas y avisos de resultados disponibles. |
| **ACT-11** | **Almacenamiento de objetos** | Almacenar y servir de forma privada documentos PDF e imágenes diagnósticas. |

Actores especialmente influyentes en la arquitectura: paciente y representante por la autorización; validador por la seguridad clínica; administrador y auditor por la gobernanza.

## 6. Historias de usuario

| ID | Historia de usuario |
|---|---|
| **HU01** | Como paciente, quiero consultar disponibilidad por especialidad, profesional y fecha, para elegir una cita conveniente. |
| **HU02** | Como paciente, quiero reservar, reprogramar o cancelar citas, para organizar mi atención médica. |
| **HU03** | Como paciente, quiero consultar y descargar mis resultados publicados, para acceder sin acudir al hospital solo por documentos. |
| **HU04** | Como agente de admisión, quiero registrar y buscar pacientes, para brindar atención asistida. |
| **HU05** | Como personal de laboratorio, quiero registrar resultados y enviarlos a revisión profesional. |
| **HU06** | Como personal de imágenes, quiero asociar informes PDF e imágenes representativas a estudios diagnósticos. |
| **HU07** | Como profesional validador, quiero aprobar o rechazar informes antes de su publicación. |
| **HU08** | Como administrador, quiero gestionar especialidades, profesionales, horarios, roles y permisos. |
| **HU09** | Como paciente, quiero recibir avisos cuando cambie una cita o se publique un resultado. |
| **HU10** | Como representante autorizado, quiero consultar citas y resultados del paciente sin compartir credenciales. |
| **HU11** | Como paciente o responsable legal, quiero solicitar y gestionar una representación autorizada. |
| **HU12** | Como paciente o responsable legal, quiero revocar una autorización de representación. |
| **HU13** | Como auditor autorizado, quiero consultar registros de acceso y operaciones sobre información clínica. |

La descarga de resultados aparecía duplicada en versiones iniciales y se consolidó en HU03.

## 7. Requisitos funcionales

| ID | Requisito funcional |
|---|---|
| **RF01** | Registrar y activar pacientes sin cuentas duplicadas. |
| **RF02** | Autenticar y autorizar según roles y recursos asignados. |
| **RF03** | Consultar disponibilidad por especialidad, profesional y fecha. |
| **RF04** | Reservar cupos evitando doble asignación concurrente. |
| **RF05** | Reprogramar y cancelar citas de forma consistente. |
| **RF06** | Registrar solicitudes y resultados de laboratorio asociados al paciente. |
| **RF07** | Adjuntar informes PDF e imágenes permitidas a estudios diagnósticos. |
| **RF08** | Validar y autorizar la publicación de resultados mediante un profesional competente. |
| **RF09** | Consultar y descargar de forma segura los resultados publicados. |
| **RF10** | Enviar notificaciones asíncronas de citas y resultados. |
| **RF11** | Administrar servicios, especialidades, horarios, roles y permisos. |
| **RF12** | Registrar auditoría de accesos y modificaciones relevantes. |
| **RF13** | Representar pacientes mediante autorización verificable y revocable. |

### Trazabilidad HU → RF

| Historia | Requisitos relacionados |
|---|---|
| HU01 | RF03 |
| HU02 | RF04, RF05 |
| HU03 | RF09 |
| HU04 | RF01 |
| HU05 | RF06 |
| HU06 | RF07 |
| HU07 | RF08 |
| HU08 | RF11 |
| HU09 | RF10 |
| HU10 | RF02, RF09, RF13 |
| HU11 | RF13 |
| HU12 | RF13 |
| HU13 | RF02, RF12 |

Los requisitos de mayor impacto arquitectónico son RF04, RF08, RF09, RF10, RF12 y RF13.

## 8. Atributos de calidad

| ID | Atributo | Escenario esperado |
|---|---|---|
| **AC01** | Rendimiento | Consultas esenciales dentro de tiempos definidos bajo alta concurrencia. |
| **AC02** | Escalabilidad | Aumento progresivo de usuarios sin degradación significativa. |
| **AC03** | Disponibilidad | Operación durante el horario establecido. |
| **AC04** | Seguridad | Protección contra accesos no autorizados a datos y operaciones sensibles. |
| **AC05** | Integridad | Una sola reserva confirmada por cupo y datos consistentes. |
| **AC06** | Confiabilidad | Fallos secundarios no invalidan operaciones principales confirmadas. |
| **AC07** | Mantenibilidad | Módulos con dependencias controladas y cambios aislados. |
| **AC08** | Accesibilidad | Interfaz responsive y alineada con WCAG 2.2 AA. |
| **AC09** | Recuperación | Respaldos y restauración comprobables con RPO y RTO definidos. |

Los atributos prioritarios son seguridad, integridad, confiabilidad y mantenibilidad. Rendimiento y recuperación actúan como soportes de capacidad y continuidad.

## 9. Restricciones

| ID | Restricción | Consecuencia |
|---|---|---|
| **RC01** | Aplicación web | Acceso mediante navegadores modernos y diseño responsive. |
| **RC02** | Control de versiones | Código y documentación gestionados con Git. |
| **RC03** | Protección de datos | Cumplimiento de la legislación peruana aplicable. |
| **RC04** | Sin HCE integral | No incluye historia clínica completa ni diagnóstico automático. |
| **RC05** | Estudios iniciales | Laboratorio, radiografía, ecografía y tomografía. |
| **RC06** | Sin PACS/DICOM completo | Uso de PDF e imágenes optimizadas. |
| **RC07** | Sin integraciones externas reales | RENIEC, SIS y HIS pueden simularse en esta versión. |
| **RC08** | Atención presencial | Alternativa para personas sin conectividad. |

Restricciones de mayor efecto: RC01 orienta la interfaz; RC03 condiciona la seguridad; RC06 obliga a separar archivos; RC07 favorece adaptadores simulados y reemplazables.

## 10. Drivers arquitectónicos

| ID | Driver | Origen | Implicación arquitectónica |
|---|---|---|---|
| **DA01** | Respuesta adecuada con alta concurrencia y crecimiento de usuarios. | AC01, AC02 | Escalamiento, caché, conexiones y pruebas de carga. |
| **DA02** | Una sola reserva confirmada por cupo concurrente. | AC05 | Transacciones, unicidad, idempotencia y control de concurrencia. |
| **DA03** | Protección de pacientes, resultados y operaciones sensibles. | AC04 | Autenticación, autorización por recurso, cifrado y auditoría. |
| **DA04** | PDF e imágenes separados de los datos transaccionales. | RC06, AC01 | Almacenamiento de objetos compatible con S3. |
| **DA05** | La falla de notificación no invalida una operación confirmada. | AC06 | Eventos persistidos, proceso asíncrono y reintentos. |
| **DA06** | Cambios de una función sin afectar módulos no relacionados. | AC07 | Monolito modular, Clean Architecture y pruebas independientes. |
| **DA07** | Respaldos y restauración comprobables. | AC09 | Copias, RPO, RTO y simulacros de restauración. |

### Priorización usada para seleccionar tecnologías

- **Principales:** DA02, DA03, DA04, DA05 y DA06, porque cambian directamente la estructura del sistema.
- **Soporte de capacidad:** DA01.
- **Soporte de continuidad:** DA07.

## 11. Decisiones arquitectónicas

| ID | Decisión | Driver | Justificación y resultado |
|---|---|---|---|
| **ADR-001** | Monolito modular + workers | DA01, DA06 | Un despliegue simple con límites modulares y procesos asíncronos. |
| **ADR-002** | Spring Boot + Spring Modulith | DA06 | Límites verificables y comunicación controlada entre módulos. |
| **ADR-003** | Clean Architecture | DA06 | Dominio y casos de uso independientes de frameworks y servicios externos. |
| **ADR-004** | PostgreSQL + ACID | DA02 | Unicidad y exclusión para impedir doble reserva. |
| **ADR-005** | Autorización por objeto + auditoría | DA03 | Permisos sobre cada recurso clínico y trazabilidad. |
| **ADR-006** | MinIO / S3 privado | DA04 | Archivos fuera de tablas y acceso temporal autorizado. |
| **ADR-007** | Eventos y notificación asíncrona | DA05 | Persistencia y reintentos sin bloquear ni revertir la cita. |
| **ADR-008** | REST / OpenAPI; FHIR conceptual | DA03, DA06 | Contratos documentados e interoperabilidad futura. |
| **ADR-009** | k6 y observabilidad | DA01 | Medir latencia, errores y saturación antes de escalar. |

## 12. Selección tecnológica justificada

| Prioridad del análisis | Tecnología seleccionada | Por qué responde al problema |
|---|---|---|
| **DA02 · Integridad** | **PostgreSQL 16 + Redis 7** | PostgreSQL aporta transacciones ACID y restricciones únicas; Redis puede coordinar intentos concurrentes mediante llaves con expiración. La base de datos sigue siendo la garantía final de unicidad. |
| **DA03 · Seguridad** | **Spring Security + JWT + autorización por recurso + auditoría** | Controla roles y propiedad/representación de cada recurso clínico, y registra acciones sensibles. |
| **DA04 · Archivos** | **MinIO / S3** | Mantiene PDF e imágenes fuera de la base transaccional y permite enlaces prefirmados de corta duración. |
| **DA05 · Confiabilidad** | **Eventos Spring Modulith + workers + publicación persistente/outbox** | La cita se confirma primero; la notificación queda pendiente y se reintenta si falla el correo. |
| **DA06 · Mantenibilidad** | **Monolito modular + Clean Architecture + Spring Modulith** | Conserva límites de módulos y evita que el dominio dependa de frameworks o proveedores. |
| **DA01 · Capacidad** | **k6 + Actuator + Micrometer + OpenTelemetry** | Permite medir p95, errores, CPU, memoria, conexiones y trazas antes de decidir escalamiento. |
| **DA07 · Recuperación** | **Backups + RPO/RTO + simulacros** | Convierte la recuperación en una capacidad medible y no en una suposición. |
| **RC01 / AC08 · Canal web** | **Angular 18 + TypeScript** | SPA por componentes, inyección de dependencias y soporte para interfaz responsive y accesible. |

### Alternativas descartadas

| Alternativa | Motivo de descarte |
|---|---|
| Microservicios | Añaden red, consistencia distribuida, observabilidad y operación innecesarias para el volumen y equipo previstos. |
| Monolito tradicional | Favorece acoplamiento creciente y no satisface DA06. |
| Archivos BLOB en PostgreSQL | Aumentan el tamaño de tablas y respaldos, y mezclan documentos con transacciones. |
| Dependencia directa del proveedor de correo | Acopla el caso de uso a un servicio externo y hace que sus fallas afecten el flujo principal. |

## 13. Escenarios de calidad y verificación

> Las métricas marcadas como propuestas todavía deben validarse en un entorno de prueba acordado.

| Código | Atributo | Estímulo y condición | Respuesta / medida | Verificación | Estado |
|---|---|---|---|---|---|
| **EQ-01** | Rendimiento | Consulta de disponibilidad o citas bajo carga representativa. | Propuesta: p95 ≤ 3 s, menos de 1 % de errores con 200 usuarios simultáneos. | k6 y métricas. | Pendiente de validar entorno y medida. |
| **EQ-02** | Escalabilidad | Carga creciente de 100 a 1 000 usuarios. | Mantener límites acordados de latencia y errores. | k6, CPU, RAM y conexiones. | Pendiente de confirmar capacidad esperada. |
| **EQ-03** | Disponibilidad | Operación durante horario o falla de componente. | Propuesta: 99 % mensual durante horario definido. | Monitoreo y cálculo de interrupciones. | Pendiente de aprobar meta. |
| **EQ-04** | Seguridad | Usuario intenta acceder a un informe ajeno o ejecutar una acción sin permiso. | Rechazar 100 % de casos de prueba, no exponer datos y auditar el intento. | Pruebas de acceso y revisión de trazas. | Pendiente de matriz detallada de permisos. |
| **EQ-05** | Integridad | 100 solicitudes compiten por el mismo cupo. | Exactamente 1 respuesta exitosa; 99 conflictos HTTP 409; una sola reserva en BD. | k6 + verificación de PostgreSQL. | Pendiente de implementar restricción final. |
| **EQ-06** | Confiabilidad | El correo falla durante una reserva. | Cita confirmada y evento persistido para reintento. | Simular caída y restauración de SMTP. | Pendiente de política de reintentos. |
| **EQ-07** | Mantenibilidad | Cambia una regla o proveedor. | Cambio localizado y pruebas/reglas modulares aprobadas. | Pruebas y verificación Spring Modulith. | Pendiente de reglas automáticas completas. |
| **EQ-08** | Accesibilidad | Uso desde móvil con conexión limitada. | WCAG 2.2 AA y funcionamiento desde 360 px sin scroll horizontal. | Lighthouse, axe y revisión manual. | Pendiente de páginas y dispositivos prioritarios. |
| **EQ-09** | Recuperación | Restauración tras falla catastrófica. | RPO y RTO acordados, integridad comprobada. | Simulacro de backup y restore. | Pendiente de definir RPO/RTO. |

## 14. Arquitectura de software

### Estilo arquitectónico

**Monolito modular con workers asíncronos.** Todos los módulos del backend se despliegan juntos, pero se mantienen separados por APIs internas, contratos y reglas de dependencia. Las tareas secundarias, como notificaciones y generación de documentos, se procesan fuera del hilo HTTP.

### Enfoque interno

Cada módulo aplica **Clean Architecture**:

| Capa | Contenido | Regla |
|---|---|---|
| **Dominio** | Entidades, objetos de valor, reglas e interfaces/puertos. | No depende de Angular, Spring, HTTP, SQL ni proveedores. |
| **Aplicación** | Casos de uso, comandos y coordinación. | Depende solamente del dominio. |
| **Infraestructura** | Repositorios y adaptadores concretos. | Implementa puertos del dominio mediante tecnologías externas. |
| **Presentación** | Componentes web o controladores REST y DTO. | Traduce la entrada a llamadas de aplicación. |
| **Composición** | Configuración e inyección de dependencias. | Selecciona implementaciones concretas. |

### Módulos objetivo del backend

| Módulo | Responsabilidad |
|---|---|
| Identidad y acceso | Usuarios, autenticación, roles, permisos y representación autorizada. |
| Citas médicas | Disponibilidad, reserva concurrente, reprogramación y cancelación. |
| Laboratorio | Solicitudes, resultados y envío a validación. |
| Diagnóstico por imágenes | Estudios, informes PDF e imágenes representativas. |
| Notificaciones | Confirmaciones, avisos, persistencia y reintentos. |
| Auditoría | Trazas de accesos y modificaciones sensibles. |
| Administración | Especialidades, profesionales, horarios, cuentas y permisos. |

### Reglas del monolito modular

1. Todos los módulos del backend se despliegan juntos.
2. Un módulo solo usa la API pública de otro módulo.
3. Ningún módulo lee o modifica directamente las tablas de otro.
4. Cada sistema externo se encapsula en un adaptador único.
5. Cada módulo usa Clean Architecture internamente.
6. Las operaciones principales no dependen sincrónicamente de tareas secundarias falibles.

### Vista simplificada

```mermaid
flowchart LR
    U[Pacientes y personal] --> SPA[Angular 18 SPA]
    SPA -->|HTTPS REST + JWT| API[Backend monolito modular]
    API --> MOD[Identidad · Citas · Laboratorio · Imágenes · Auditoría · Administración]
    MOD --> PG[(PostgreSQL 16)]
    MOD --> REDIS[(Redis 7)]
    MOD --> S3[(MinIO / S3)]
    MOD -. eventos .-> W[Workers]
    W --> SMTP[Correo SMTP]
    MOD --> EXT[RENIEC / Firma digital]
```

## 15. Diseño de software

### Módulo de referencia: Citas

Clases y contratos principales:

| Elemento | Capa | Responsabilidad |
|---|---|---|
| `Cita` | Dominio | Estados y reglas invariantes de una cita. |
| `HorarioCupo` | Dominio | Profesional, especialidad, fecha y clave de concurrencia. |
| `Paciente` | Dominio | Identidad y validación básica. |
| `RepositorioCitas` | Dominio | Contrato de persistencia de citas. |
| `RepositorioHorarios` | Dominio | Contrato de consulta y actualización de cupos. |
| `NotificadorPaciente` | Dominio | Contrato para confirmar o cancelar. |
| `ValidadorIdentidad` | Dominio | Contrato para validación de DNI. |
| `ConsultarDisponibilidadCasoUso` | Aplicación | Filtra cupos futuros y libres. |
| `ReservarCitaCasoUso` | Aplicación | Consulta cupo, calcula copago, crea, persiste y notifica. |
| `CancelarCitaCasoUso` | Aplicación | Valida anticipación, actualiza y notifica. |
| Adaptadores memoria/HTTP/correo | Infraestructura | Implementaciones intercambiables de los contratos. |
| `app.config.ts` | Composición | Selecciona adaptadores e inyecta casos de uso. |

### Reglas de negocio materializadas en el prototipo

- DNI del paciente con exactamente ocho dígitos.
- Paciente con nombres y apellidos obligatorios.
- Las citas solo pueden crearse para horarios futuros.
- No se crea una cita sobre un cupo ocupado.
- Solo una cita programada puede confirmarse.
- Solo una cita confirmada puede marcarse como atendida.
- No se cancela una cita atendida o ya cancelada.
- La cancelación requiere como mínimo dos horas de anticipación.
- Paciente SIS: copago S/ 0.00.
- Paciente EsSalud: copago S/ 10.00.
- Paciente particular: paga la tarifa base.

### Patrones aplicados

| Patrón | Aplicación |
|---|---|
| **Repository** | Aísla el dominio de memoria, HTTP, SQL u ORM. |
| **Adapter** | Encapsula RENIEC, correo, S3 y otros proveedores. |
| **Observer / eventos** | Desacopla citas y resultados de notificaciones y auditoría. |
| **Decorator** | Permite incorporar caché Redis sin cambiar el contrato del repositorio. |
| **Dependency Injection** | Conecta puertos y adaptadores en la raíz de composición. |
| **Strategy** | Previsto para reglas variables de turnos o validación de estudios. |

### Principios SOLID

| Principio | Aplicación en HRA |
|---|---|
| SRP | Controlador, caso de uso, entidad y repositorio tienen responsabilidades diferentes. |
| OCP | Se agregan adaptadores de correo/SMS sin modificar el caso de uso. |
| LSP | Cualquier implementación válida de un puerto puede sustituir a otra. |
| ISP | Los contratos contienen solo las operaciones requeridas por el consumidor. |
| DIP | Los casos de uso dependen de interfaces del dominio, no de infraestructura. |

## 16. Flujo crítico: reservar una cita

```text
1. El paciente envía POST /api/v1/citas.
2. La presentación valida los datos y construye el comando.
3. El caso de uso intenta adquirir el control del cupo.
4. Se comprueba en persistencia que no exista una reserva válida.
5. El dominio crea y valida la entidad Cita.
6. PostgreSQL confirma la transacción y la restricción de unicidad.
7. Se publica un evento de cita confirmada.
8. Un worker intenta enviar la notificación.
9. La API responde 201 si se confirmó o 409 si el cupo fue ocupado.
```

```mermaid
sequenceDiagram
    actor P as Paciente
    participant API as API REST
    participant R as Redis
    participant D as Dominio
    participant DB as PostgreSQL
    participant E as Evento/Worker

    P->>API: POST /citas
    API->>R: SET NX EX para el cupo
    API->>D: crear y validar Cita
    D->>DB: transacción + unicidad
    alt Cupo libre
        DB-->>API: confirmación
        API->>E: publicar notificación
        API-->>P: 201 Created
    else Cupo ocupado
        DB-->>API: conflicto
        API-->>P: 409 Conflict
    end
```

Principio central: **Redis reduce la contención, pero PostgreSQL y sus restricciones son la garantía final de integridad**.

## 17. Modelo C4

| Nivel | Pregunta | Contenido del proyecto |
|---|---|---|
| **Nivel 1 · Contexto** | ¿Quién usa el sistema y con qué sistemas se integra? | Paciente, admisión, profesionales, administración, HRA y servicios externos. |
| **Nivel 2 · Contenedores** | ¿Qué unidades ejecutables y almacenes existen? | SPA, API, workers, PostgreSQL, Redis, MinIO/S3 y externos. |
| **Nivel 3 · Componentes** | ¿Cómo se organiza el backend? | Módulos funcionales, APIs públicas, eventos y adaptadores. |
| **Nivel 4 · Código** | ¿Qué clases colaboran en el flujo crítico? | `CitaController`, casos de uso, entidades, puertos y adaptadores. |

Documentos fuente:

- [C4 Nivel 1: contexto](Docs/04-modelo-c4/Nivel1-DiagramadeContextodelSistema.md)
- [C4 Nivel 2: contenedores](Docs/04-modelo-c4/Nivel2-DiagramadeContenedores.md)
- [C4 Nivel 3: componentes](Docs/04-modelo-c4/Nivel3-Diagrama-de-Componentes.md)
- [C4 Nivel 4: código](Docs/04-modelo-c4/Nivel4-DiagramadeCodigo.md)

## 18. Estado actual del prototipo

### Implementado en el repositorio

- Proyecto Angular 18 con TypeScript.
- Componente de demostración para listar y reservar cupos.
- Entidades `Paciente`, `HorarioCupo` y `Cita`.
- Reglas tarifarias básicas.
- Contratos `RepositorioCitas`, `RepositorioHorarios`, `NotificadorPaciente` y `ValidadorIdentidad`.
- Casos de uso de consulta, reserva y cancelación.
- Repositorios en memoria.
- Adaptador HTTP alternativo para citas.
- Notificador de consola y adaptador de correo simulado.
- Validador RENIEC simulado.
- Raíz de composición mediante `InjectionToken` de Angular.
- Seis pruebas de dominio y caso de uso declaradas en `dominio.pruebas.ts`.

### Configuración activa

| Puerto | Adaptador activo | Alternativa incluida |
|---|---|---|
| Repositorio de citas | Memoria | API REST HTTP |
| Repositorio de horarios | Memoria | No incluida todavía |
| Notificador | Consola | Correo institucional simulado |
| Validador de identidad | RENIEC simulado | Integración real fuera del alcance actual |

### No implementado todavía

- Backend Spring Boot / Spring Modulith.
- Persistencia real PostgreSQL.
- Redis y control concurrente real.
- MinIO/S3 y URLs prefirmadas.
- Seguridad JWT/RBAC y autorización por objeto.
- Auditoría persistente.
- Eventos persistidos/outbox y workers reales.
- Módulos completos de laboratorio, imágenes, administración y representación.
- Pruebas k6, observabilidad y simulacros de recuperación.

### Estado de verificación

No existe `node_modules` en el repositorio, por lo que las pruebas y el build no se ejecutaron durante esta consolidación. Antes de afirmar que el prototipo compila y que las seis pruebas pasan, debe ejecutarse:

```bash
cd tecnologia/boilerplate-clean-arquitecture
npm install
npm run pruebas
npm run build
```

Punto técnico a revisar al ejecutar las pruebas: `Cita.crear()` marca el `HorarioCupo` como ocupado y `ReservarCitaCasoUso` solicita después `actualizarEstado(..., true)`; con el adaptador en memoria esto puede intentar ocupar el mismo objeto dos veces.

## 19. Estructura del repositorio

```text
Proyecto_HRH/
├── README.md
├── CONTEXTO_PROYECTO_HRA.md
├── sustentacion.md
├── Docs/
│   ├── 01-analisis-de-sistema/
│   ├── 02-arquitectura-software/
│   ├── 03-diseño-de-software/
│   └── 04-modelo-c4/
├── Img/
├── tecnologia/
│   └── boilerplate-clean-arquitecture/
├── Entregable/
│   └── Arquitectura.docx
└── output/
    └── Proyecto_HRA_Presentacion_15_Diapositivas_v3.pptx
```

## 20. Artefactos principales

- [README general](README.md)
- [Guion de sustentación](sustentacion.md)
- [Actores](Docs/01-analisis-de-sistema/01-actores.md)
- [Historias de usuario](Docs/01-analisis-de-sistema/02-historias-de-usuario.md)
- [Requisitos funcionales](Docs/01-analisis-de-sistema/03-requisitos-funcionales.md)
- [Atributos de calidad](Docs/01-analisis-de-sistema/04-atributos-de-calidad.md)
- [Restricciones](Docs/01-analisis-de-sistema/05-restricciones.md)
- [Drivers arquitectónicos](Docs/01-analisis-de-sistema/06-drivers-arquitectonicos.md)
- [Decisiones arquitectónicas](Docs/01-analisis-de-sistema/07-decisiones-arquitectonicas.md)
- [Escenarios de calidad](Docs/01-analisis-de-sistema/08-escenarios-atributos-calidad.md)
- [Arquitectura inicial](Docs/02-arquitectura-software/arquitectura-inicial.md)
- [Estilo arquitectónico](Docs/02-arquitectura-software/estilo-arquitectonico.md)
- [Enfoque Clean Architecture](Docs/02-arquitectura-software/enfoque-arquitectonico.md)
- [Componentes arquitectónicos](Docs/02-arquitectura-software/componentes-arquitectonicos.md)
- [Diseño interno de módulos](Docs/03-diseño-de-software/diseño-interno/diseño-interno-de-modulos.md)
- [Patrones de diseño](Docs/03-diseño-de-software/diseño-interno/patrones-de-diseño.md)
- [Principios SOLID](Docs/03-diseño-de-software/diseño-interno/principios-de-diseño.md)
- [README del prototipo Angular](tecnologia/boilerplate-clean-arquitecture/README.md)
- [Presentación final](output/Proyecto_HRA_Presentacion_15_Diapositivas_v3.pptx)

## 21. Criterio para resolver inconsistencias entre documentos

Algunos documentos conservan alternativas históricas como React, Node.js/Express o módulos de historia clínica. Para mantener una narrativa coherente se debe usar el siguiente orden:

1. Los documentos de `Docs/01-analisis-de-sistema/` definen el alcance funcional vigente.
2. Las ADR de `07-decisiones-arquitectonicas.md` definen la arquitectura objetivo.
3. Para el frontend se considera vigente **Angular 18 + TypeScript**.
4. Para el backend objetivo se considera vigente **Spring Boot 3 + Spring Modulith**.
5. El código existente en `tecnologia/` es un prototipo Angular de Clean Architecture, no el backend final.
6. React, Express, NestJS o TypeScript/Node.js se interpretan como alternativas o ejemplos anteriores, no como la selección final.
7. No debe afirmarse que existe integración real con PostgreSQL, Redis, MinIO, RENIEC, SMTP o firma digital mientras solo haya diseño o simulación.
8. No debe ampliarse el alcance a una HCE completa, porque RC04 lo excluye.

## 22. Pendientes recomendados

- Corregir y ejecutar las pruebas del prototipo Angular.
- Unificar en todos los documentos la pila tecnológica definitiva.
- Crear el backend Spring Boot/Spring Modulith por módulos.
- Implementar la restricción de unicidad del cupo en PostgreSQL.
- Definir si Redis será obligatorio o una optimización posterior a la medición.
- Implementar autorización por objeto para pacientes y representantes.
- Definir la política de reintentos y el almacenamiento de eventos pendientes.
- Definir RPO, RTO, retención y ubicación de backups.
- Validar las métricas propuestas de rendimiento, disponibilidad y escalabilidad.
- Completar las pruebas WCAG 2.2 AA.

## 23. Resumen corto reutilizable

> El proyecto HRA diseña un sistema web de citas médicas y entrega segura de resultados para el Hospital Regional Docente de Las Mercedes. El análisis identifica 11 actores, 13 historias, 13 requisitos, 9 atributos de calidad, 8 restricciones, 7 drivers, 9 ADR y 9 escenarios verificables. Los drivers prioritarios son integridad de cupos, seguridad clínica, separación de archivos, confiabilidad de notificaciones y mantenibilidad. Por ello se propone un monolito modular con workers y Clean Architecture, Angular 18 en el frontend, Spring Boot 3 + Spring Modulith en el backend, PostgreSQL 16, Redis 7, MinIO/S3, seguridad JWT, auditoría, OpenAPI y observabilidad. El repositorio contiene la documentación arquitectónica completa y un prototipo Angular con dominio, casos de uso, contratos y adaptadores en memoria; las integraciones y el backend productivo permanecen como trabajo futuro.

