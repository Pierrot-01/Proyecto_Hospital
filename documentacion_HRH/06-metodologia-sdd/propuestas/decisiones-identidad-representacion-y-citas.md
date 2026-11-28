# Propuesta Técnica: Decisiones Pendientes en Identidad, Representación y Citas Médicas

**Fecha:** 20 de noviembre de 2026  
**Director de Proyecto:** Jhony Alberto Sulca Mendoza  
**Proyecto:** Sistema Web para la Gestión de Citas Médicas y Entrega de Resultados  
**Hospital:** Hospital Regional Docente de Las Mercedes (Chiclayo)  
**Marco metodológico:** SDD (Spec-Driven Development) · Clean Architecture · ISO/IEC 25010  
**Estado del documento:** Propuesta 1: canal por correo ratificado por Jhony el 2026-11-26. Las demás propuestas conservan su estado pendiente.  

---

> [!IMPORTANT]
> **Aviso de Estado:** Este documento contiene propuestas de diseño técnico sometidas a la evaluación y decisión formal del Director de Proyecto (Jhony Alberto Sulca Mendoza). Ninguna sección de este documento constituye una aprobación formal previa ni un requisito cerrado hasta contar con su ratificación explícita. Los requerimientos vigentes del SDD se rigen exclusivamente por las especificaciones aprobadas en `specs/001` a `specs/007`.

---

## 1. Propuesta 1: Mecanismo de Primera Credencial para Personal Hospitalario Nuevo

### 1.1. Problema que aborda
El sistema cuenta con autenticación por código institucional y contraseña para el personal hospitalario (roles asistenciales, administrativos y de auditoría). En el entorno inicial existen semillas de demostración con hashes Argon2id precargados. Sin embargo, para la incorporación operativa de nuevos trabajadores en el entorno productivo, el sistema debe proveer un mecanismo seguro de enrolamiento inicial que no utilice contraseñas maestras, contraseñas enviadas en texto claro ni canales inseguros.

### 1.2. Qué exige ya el SDD vigente
- **FR-001 / FR-007:** Exigencia de credenciales únicas y contraseñas de al menos 12 caracteres almacenadas con algoritmo de hash fuerte (Argon2id con sal).
- **FR-028:** El administrador (`ADMINISTRADOR`) crea, activa, desactiva y bloquea cuentas desde la aplicación, rechazando documentos o correos duplicados.
- **US5 (FR-028 a FR-030):** El administrador realiza el gobierno de cuentas desde la aplicación.
- **C-009:** Prohibición absoluta de secretos o contraseñas en código fuente.

### 1.3. Qué decisión falta realmente
Determinar el canal y flujo administrativo específico para la entrega del primer acceso al personal nuevo dado de alta por el `ADMINISTRADOR`:
- **Decisión abierta:** ¿La primera credencial debe entregarse de forma asistida/presencial en Admisión/Sistemas (con clave temporal impresa en boleta de alta o entrega personal de credencial inicial), o mediante invitación por enlace criptográfico despachado a la casilla de correo institucional registrada del trabajador?

### 1.4. Alternativas y sus consecuencias
- **Alternativa A (Enlace criptográfico por correo institucional):**
  - *Mecanismo:* El `ADMINISTRADOR` da de alta la cuenta en estado inactivo/pendiente; el sistema despacha un correo al buzón corporativo con enlace que contiene un token criptográfico de un solo uso en el fragmento de URL (`#token=...`) para que el usuario establezca su contraseña.
  - *Consecuencias:* Requiere infraestructura SMTP institucional operativa y validación de entrega de correo; no requiere presencia física del trabajador ante el administrador.
- **Alternativa B (Enrolamiento presencial asistido con credencial temporal):**
  - *Mecanismo:* Al igual que con pacientes en ventanilla, el `ADMINISTRADOR` emite una credencial temporal impresa o entregada en mano que obliga al cambio de contraseña en el primer inicio de sesión (`debeCambiarPassword = true`).
  - *Consecuencias:* No depende de servidor SMTP en la fase inicial de despliegue; requiere comparecencia presencial del trabajador ante la oficina de administración/sistemas.

### 1.5. Recomendación argumentada
Se recomienda adoptar inicialmente la **Alternativa B** (credencial temporal con forzado de cambio de contraseña en primer login) para no condicionar la primera entrega del backend a la disponibilidad y configuración del servidor SMTP institucional del hospital. Una vez validada la infraestructura SMTP, habilitar la **Alternativa A** como canal alternativo mediante configuración de entorno.

### 1.6. Artefactos afectados
- Contratos: `auth.schemas.ts` (`CreateStaffUserSchema`, `ActivateAccountSchema`).
- Modelo: Tabla `users` (columna `must_change_password: boolean`).
- Tareas: `specs/001-autenticacion-y-rbac/tasks.md` (T080, T110).
- Pruebas: `apps/api/test/unit/application/autenticar-usuario.spec.ts`.

### 1.7. Estado
**Alternativa A ratificada por Jhony el 2026-11-26:** «por correo es lo mejor», en respuesta a la elección del canal de primer acceso del personal. Se deja sin efecto la recomendación histórica B de §1.5; no se incorpora `must_change_password` ni entrega presencial para personal. Las secciones 1.3–1.6 se conservan como antecedentes, no como tareas vigentes.

Flujo aprobado: alta INACTIVA, activación administrativa con correo registrado, token de un solo uso y evento Outbox transaccionales, enlace `/reset-password#token=...`, establecimiento de contraseña e inicio de sesión. El origen del portal se configura en `WEB_PUBLIC_ORIGIN`; producción exige HTTPS. El canal queda aprobado; esto no acredita infraestructura SMTP institucional ni cambia el acceso de pacientes en ventanilla. Artefactos vigentes: US5.5, resolución del plan, V-07 y COR-ID-B-LINK de Feature 001; se reutilizan los contratos de actualización y recuperación existentes.

---

## 2. Propuesta 2: Criterio de Verificación Documental y Vigencia en Representación de Menores y Dependientes (Hallazgo A02)

### 2.1. Problema que aborda
En `apps/api/src/modules/identity/application/use-cases/gestionar-representacion.usecase.ts`, la implementación anterior asignaba estado `ACTIVA` de forma directa con 365 días arbitrarios y comparaba el identificador de paciente (`patientId`) con el identificador de usuario (`representativeUserId`) como si fueran la misma entidad. Esto contraviene el requisito de verificación previa y desambiguación de entidades.

### 2.2. Qué exige ya el SDD vigente
- **FR-015:** Solicitud de representación registrando evidencia de autorización y alcance otorgado.
- **FR-016 (Acuerdo del 16 de noviembre de 2026):**
  1. Verificar primero por vía automática la relación del adulto autenticado con el menor y su facultad de representación.
  2. Registrar el origen, referencia de verificación, alcance y vigencia autorizados. La coincidencia de datos de identidad por sí sola no concede permisos.
  3. Si la facultad no puede resolverse automáticamente (o el servicio no está disponible), un agente autorizado de Admisión aprueba o rechaza y registra su identidad y la constancia revisada.
  4. Mantener los 5 estados oficiales: `PENDIENTE`, `ACTIVA`, `RECHAZADA`, `REVOCADA`, `VENCIDA`.
- **FR-017:** Acceso limitado al alcance y al período de vigencia.
- **FR-019:** Prohibición estricta de delegación en cadena.
- **FR-020:** Vencimiento automático al alcanzar la fecha de fin.

### 2.3. Qué decisión falta realmente
- **Decisión abierta 1 (Criterio de vigencia de representaciones):**
  El SDD exige que toda representación tenga fecha de inicio y fin (`startsAt`, `endsAt`), pero no establece plazos universales por defecto. ¿Qué regla debe aplicarse para determinar la fecha de finalización (`endsAt`) cuando no haya un documento notarial con plazo explícito?
  *(Opciones: plazo máximo de 1 año renovable; plazo vinculado a la fecha de mayoría de edad del menor; o plazo fijado discrecionalmente por el agente de Admisión según el tipo de tutela).*
- **Decisión abierta 2 (Constancias admisibles en Admisión):**
  Definición de los tipos documentales admisibles por Admisión para la aprobación manual de dependientes mayores (acta notarial de poder, resolución judicial de curatela o declaración jurada asistencial).

### 2.4. Alternativas y sus consecuencias
- **Para vigencia:**
  - *Alternativa 1A (Vigencia fija anual renovable, máx 365 días):* Simple de gestionar; requiere que los padres/apoderados renueven el vínculo anualmente.
  - *Alternativa 1B (Vigencia hasta mayoría de edad para menores):* Reduce la carga administrativa de Admisión para hijos menores, pero exige consultar o almacenar la fecha de nacimiento oficial validada por RENIEC.
- **Para constancias:**
  - *Alternativa 2A (Catálogo cerrado de tipos documentales):* Registro con enum en base de datos (`PARTIDA_NACIMIENTO`, `PODER_NOTARIAL`, `RESOLUCION_JUDICIAL`).
  - *Alternativa 2B (Texto libre / Referencia documental):* Flexibilidad para registrar número de expediente o constancia física revisada en ventanilla.

### 2.5. Recomendación argumentada
- Se recomienda que la vigencia sea establecida explícitamente en cada solicitud y verificada por Admisión, estableciendo un límite máximo de 365 días calendario para representaciones por tutela/poder, y que la vigencia de hijos menores se vincule a la fecha de nacimiento obtenida del verificador de filiación.
- La aprobación manual en Admisión debe exigir registrar el identificador del personal de Admisión revisor (`reviewedByUserId`), el código del tipo documental y el número de referencia documental.

### 2.6. Artefactos afectados
- Contratos: `representation.schemas.ts` (`CreateRepresentationRequestSchema`, `ApproveRepresentationSchema`).
- Modelo: Tablas `representations` y `representation_scopes`.
- Dominio: `Representacion` entidad, `GestionarRepresentacionUseCase`.
- Tareas: `specs/001-autenticacion-y-rbac/tasks.md` (T116, T117).
- Pruebas: `apps/api/test/unit/application/gestionar-representacion.spec.ts`.

### 2.7. Estado
**Pendiente de decisión y aprobación por el Director de Proyecto.**

---

## 3. Propuesta 3: Delimitación de Acceso Asistencial vs. Técnico entre Administrador y Admisión en Citas Médicas (Hallazgo A01)

### 3.1. Problema que aborda
En el backend (`AppointmentsController`), se incluía al rol `ADMINISTRADOR` junto a `AGENTE_ADMISION` para gestionar y consultar citas de cualquier paciente. No obstante, en la matriz de permisos fija (**FR-009 / FR-012**), el `ADMINISTRADOR` es un rol de administración técnica de la plataforma (`user:manage`, `role:assign`, `session:revoke:any`, `audit:scope:manage`) y carece de permisos de gestión de citas (`appointment:manage`) o datos de pacientes (`patient:manage`).

### 3.2. Qué exige ya el SDD vigente
- **FR-009 / FR-010:** Control de acceso basado en roles con el principio de mínimo privilegio y denegación por defecto. Los nueve roles predefinidos poseen alcances delimitados.
- **FR-011:** Verificación por objeto: los pacientes acceden solo a sus datos; los representantes solo a sus representados activos; el personal solo a su alcance asignado.
- **FR-012:** Matriz fija y no editable en esta versión; prohíbe el escalamiento horizontal y vertical de privilegios.
- **US5 (FR-028 a FR-030):** Especifica explícitamente: *"Su rol administrativo por sí solo carece de acceso clínico."*
- **`matriz-permisos.ts`:**
  - `AGENTE_ADMISION`: autorizado con `appointment:manage`, `patient:manage`, `representation:approve`.
  - `ADMINISTRADOR`: autorizado con `user:manage`, `role:assign`, `session:revoke:any`, `audit:scope:manage`. **No cuenta con `appointment:manage` ni `patient:manage`**.

### 3.3. Qué decisión falta realmente
Ratificar formalmente que el rol `ADMINISTRADOR` debe permanecer estrictamente circunscrito al gobierno técnico del sistema (usuarios, roles, sesiones y configuración), sin facultades para crear, listar, cancelar citas ni emitir boletas de atención asistencial, delegando toda operación asistencial de ventanilla exclusivamente en el personal con rol `AGENTE_ADMISION`.

### 3.4. Alternativas y sus consecuencias
- **Alternativa A (Principio de mínimo privilegio estricto - SDD vigente):**
  - El `ADMINISTRADOR` no puede operar citas de pacientes ni emitir tickets. Si un usuario con cuenta de administrador requiere además operar citas asistenciales en ventanilla, el sistema debe asignarle explícitamente el rol `AGENTE_ADMISION` mediante `user_roles`.
  - *Consecuencias:* Garantiza estricta separación de responsabilidades y cumplimiento de la Ley N° 29733 (auditoría sin privilegios opacos).
- **Alternativa B (Concesión excepcional de bypass asistencial al Administrador):**
  - Modificar `matriz-permisos.ts` para otorgarle `appointment:manage` al `ADMINISTRADOR`.
  - *Consecuencias:* Contradice la especificación aprobada de US5 (*"Su rol administrativo por sí solo carece de acceso clínico"*), vulnera el principio de mínimo privilegio y crea un riesgo de seguridad donde el administrador técnico accede a agendas clínicas ajenas sin justificación operativa.

### 3.5. Recomendación argumentada
Se recomienda ratificar la **Alternativa A** (estricta adherencia al SDD vigente):
- En `AppointmentsController`, se eliminó el rol `ADMINISTRADOR` de las compuertas asistenciales (`book`, `list`, `cancel`, `getTicket`).
- Únicamente los pacientes titulares, representantes activos vigentes con alcance `CITAS`, y trabajadores con rol `AGENTE_ADMISION` están autorizados para operar sobre citas médicas.

### 3.6. Artefactos afectados
- Código: `apps/api/src/modules/appointments/presentation/controllers/appointments.controller.ts`.
- Pruebas unitarias: `apps/api/test/unit/presentation/appointments-controller.spec.ts`.
- Pruebas de integración: `apps/api/test/integration/appointments-authorization.spec.ts`.
- Tareas: `specs/002-reserva-citas/tasks.md` (T048).

### 3.7. Estado
**Pendiente de ratificación formal por el Director de Proyecto.**
