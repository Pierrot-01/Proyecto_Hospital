# 03. Plantillas y Anatomía de Artefactos de Spec Kit

A continuación se detalla la estructura y el contenido estándar de los archivos fundamentales en un proyecto gobernado por Spec Kit.

---

## 1. Plantilla de Constitución: `.specify/memory/constitution.md`

```markdown
# Constitución del Proyecto [Nombre]

## Principios Rectores
1. **Seguridad y Privacidad Primero:** Todo dato sensible (datos médicos, credenciales) debe encriptarse en reposo y en tránsito.
2. **Arquitectura Limpia / Modular:** Separación estricta entre capa de presentación, casos de uso (dominio) e infraestructura.
3. **Contratos Primero:** No se escribe un endpoint backend ni una pantalla frontend sin su especificación de contrato (OpenAPI o Zod).
4. **Trazabilidad:** Cada commit debe vincularse a una tarea identificada (`TXXX`) y a una historia de usuario (`HXXX`).

## Stack Tecnológico y Restricciones
* **Backend:** Node.js / NestJS (o Express con TypeScript estricto).
* **Almacenamiento de Datos:** PostgreSQL 16 con Drizzle ORM.
* **Almacenamiento de Objetos / Archivos Pesados:** MinIO (S3 Compatible).
* **Autenticación y Autorización:** JWT con control de acceso basado en roles (RBAC).
* **Documentación de APIs:** OpenAPI 3.0 / Swagger.

## Estándares de Calidad y Pruebas
* Pruebas unitarias obligatorias para la lógica de dominio (cobertura mínima 80%).
* Pruebas de integración para cada endpoint expuesto.
* Prohibido el uso de tipos `any` en TypeScript.
```

---

## 2. Plantilla de Especificación Funcional: `specs/[feature]/spec.md`

```markdown
# Especificación: [001-Nombre-de-la-Característica]

## 1. Visión General y Propósito
Breve resumen del problema de negocio que resuelve esta característica y quiénes se benefician.

## 2. Historias de Usuario
### HU01: [Título de la Historia]
* **Como:** [Actor / Rol]
* **Quiero:** [Acción o capacidad requerida]
* **Para:** [Beneficio o valor esperado]

#### Criterios de Aceptación (Escenarios)
* **Escenario 1 (Camino Feliz):**
  * **Dado que** el paciente ha iniciado sesión y tiene citas pendientes,
  * **Cuando** hace clic en "Ver Citas",
  * **Entonces** el sistema muestra la lista ordenada cronológicamente con fecha, médico y especialidad.
* **Escenario 2 (Sin citas):**
  * **Dado que** el paciente no cuenta con registros previos,
  * **Cuando** accede a la sección,
  * **Entonces** el sistema muestra un mensaje informativo invitándolo a reservar su primera cita.

## 3. Reglas de Negocio
* **RN01:** Un paciente no puede tener dos citas agendadas en la misma especialidad el mismo día.
* **RN02:** Las cancelaciones deben realizarse con al menos 24 horas de anticipación.

## 4. Casos Borde y Manejo de Errores
* ¿Qué ocurre si la base de datos no responde?
* ¿Qué ocurre si el cupo se agota mientras el usuario completa el formulario?

## 5. Suposiciones y Fuera de Alcance
* Fuera de alcance: Pasarela de pagos en línea (en esta versión la atención está cubierta por SIS).
```

---

## 3. Plantilla de Plan Técnico: `specs/[feature]/plan.md`

```markdown
# Plan Técnico: [001-Nombre-de-la-Característica]

## 1. Alineación con la Constitución
* [x] Cumple con separación por capas (Clean Architecture).
* [x] No introduce librerías no autorizadas.
* [x] Maneja autorización RBAC para los roles especificados.

## 2. Arquitectura de la Solución
Diagrama de flujo o de componentes que describe la interacción entre controladores, servicios y repositorios.

## 3. Definición de Contratos (API)
Referencia al archivo de contrato: `contracts/citas-api.yaml`
* Endpoint: `POST /api/v1/citas`
* Parámetros de entrada, códigos de respuesta (201, 400, 401, 409, 500).

## 4. Modelo de Datos (`data-model.md`)
* Nueva tabla / entidad: `CitaMedica`
  * `id`: UUID (PK)
  * `paciente_id`: UUID (FK)
  * `medico_id`: UUID (FK)
  * `fecha_hora`: Timestamp
  * `estado`: Enum (PROGRAMADA, ATENDIDA, CANCELADA)

## 5. Dependencias y Cambios en Archivos
* Archivos a crear:
  * `src/modules/citas/domain/cita.entity.ts`
  * `src/modules/citas/application/crear-cita.usecase.ts`
  * `src/modules/citas/infrastructure/cita.controller.ts`
```

---

## 4. Plantilla de Lista de Tareas: `specs/[feature]/tasks.md`

```markdown
# Tareas de Implementación: [001-Nombre-de-la-Característica]

- [ ] **T001 - Modelo y Migración de Base de Datos**
  - Crear migración SQL con Drizzle ORM para la tabla `citas`.
  - Archivo: `apps/api/src/modules/appointments/infrastructure/persistence/migrations/XXXX_appointments_schema.sql`
  - Dependencias: Ninguna

- [ ] **T002 - DTOs y Esquemas de Validación**
  - Definir DTO `CrearCitaDto` con validaciones de tipo, fecha futura y formato de UUID.
  - Archivo: `src/modules/citas/dtos/crear-cita.dto.ts`
  - Dependencias: T001

- [ ] **T003 - Implementación del Caso de Uso (Dominio)**
  - Implementar lógica de validación de negocio (RN01: no doble cita).
  - Archivo: `src/modules/citas/application/crear-cita.usecase.ts`
  - Dependencias: T002

- [ ] **T004 - Controlador y Rutas API**
  - Exponer endpoint `POST /api/v1/citas` protegido por guard JWT y RBAC.
  - Archivo: `src/modules/citas/infrastructure/cita.controller.ts`
  - Dependencias: T003

- [ ] **T005 - Pruebas Automatizadas**
  - Escribir pruebas unitarias para el caso de uso y prueba de integración para el endpoint.
  - Archivo: `test/modules/citas/crear-cita.e2e-spec.ts`
  - Dependencias: T004
```

