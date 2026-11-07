# Feature Specification: Autenticación, Autorización por Roles y Representación de Pacientes

**Feature Branch**: `001-autenticacion-y-rbac`

**Created**: 2026-11-07

**Status**: Draft

**Input**: User description: "001-autenticacion-y-rbac — autenticación segura, control de acceso por rol y por recurso, representación autorizada de pacientes y auditoría de accesos a información clínica."

## Clarifications

### Session 2026-11-07

- Q: ¿Cómo deben administrarse los permisos de los roles en esta versión? → A: Matriz fija por rol; el administrador solo asigna o retira roles a los usuarios.
- Q: ¿Qué alcance debe tener un auditor autorizado sobre los registros de auditoría? → A: Alcance asignado por módulo o paciente; no existe auditor global en esta versión.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Inicio y cierre de sesión seguro (Priority: P1)

Un paciente, un miembro del personal hospitalario o un auditor accede al sistema con sus
credenciales, obtiene una sesión segura y puede cerrarla. El sistema rechaza credenciales
inválidas, bloquea intentos repetidos y expira sesiones inactivas.

**Why this priority**: Sin autenticación no se puede proteger ninguna otra capacidad. Es la base
de la confidencialidad (Ley N° 29733) y de la trazabilidad exigida por la Constitución.

**Independent Test**: Crear una cuenta activa; iniciar sesión con credenciales correctas e
incorrectas; verificar sesión, cierre, expiración y bloqueo. Entrega valor por sí sola: solo
usuarios autorizados ingresan.

**Acceptance Scenarios**:

1. **Given** una cuenta activa con credenciales válidas, **When** el usuario se autentica,
   **Then** se establece una sesión y accede a la vista inicial de su rol.
2. **Given** credenciales inválidas, **When** el usuario intenta iniciar sesión, **Then** el
   acceso es denegado con un mensaje genérico y el intento queda auditado.
3. **Given** cinco intentos fallidos consecutivos en 15 minutos, **When** el usuario vuelve a
   intentar, **Then** la cuenta se bloquea temporalmente por 15 minutos y el evento se audita.
4. **Given** una sesión autenticada, **When** el usuario cierra sesión, **Then** la sesión se
   invalida en el servidor y la credencial no puede reutilizarse.
5. **Given** una sesión inactiva por 15 minutos, **When** el usuario intenta operar, **Then** la
   sesión expira y se exige autenticación nuevamente.
6. **Given** un usuario que olvidó su contraseña, **When** solicita recuperación, **Then** recibe
   un mecanismo de un solo uso con vigencia limitada y la respuesta no revela si la cuenta existe.
7. **Given** una cuenta deshabilitada, **When** el usuario intenta autenticarse, **Then** el
   acceso es denegado y el evento queda auditado.

---

### User Story 2 - Control de acceso por rol y por recurso (Priority: P1)

Cada rol accede únicamente a las funciones y datos que le corresponden. Además del rol, el
sistema verifica la titularidad del recurso: un paciente solo accede a sus propios datos y un
representante solo a los pacientes con representación activa.

**Why this priority**: Es el núcleo del cumplimiento de la Ley N° 29733 y evita el escalamiento
horizontal y vertical de privilegios. Sin esto, la autenticación no protege nada.

**Independent Test**: Con cuentas de cada rol, intentar operaciones permitidas y prohibidas;
verificar denegación del 100% y registro de auditoría.

**Acceptance Scenarios**:

1. **Given** un paciente autenticado, **When** solicita datos clínicos de otro paciente,
   **Then** el acceso es denegado sin revelar la existencia del recurso y el intento se audita.
2. **Given** un usuario con rol de laboratorio, **When** intenta administrar roles o permisos,
   **Then** el acceso es denegado.
3. **Given** un auditor autorizado, **When** intenta acceder a datos clínicos fuera de su alcance
   de auditoría, **Then** el acceso es denegado.
4. **Given** un cambio de rol o permiso, **When** el usuario realiza una nueva solicitud,
   **Then** se aplican los nuevos permisos y el cambio queda auditado.
5. **Given** una solicitud sin sesión válida a una capacidad protegida, **When** llega al sistema,
   **Then** se rechaza sin revelar información del recurso.
6. **Given** un usuario autenticado, **When** intenta asignarse a sí mismo un rol superior,
   **Then** la operación es denegada y auditada.

---

### User Story 3 - Representación autorizada de pacientes (Priority: P2)

Un paciente o su responsable legal solicita que otra persona actúe en su nombre. Un agente de
admisión autorizado verifica la evidencia legal, el representante acepta y la representación
queda activa con vigencia definida. El paciente o responsable legal puede revocarla en cualquier
momento.

**Why this priority**: Corresponde a HU11 y HU12 (RF13). Permite atender a menores y dependientes
sin compartir credenciales, manteniendo la trazabilidad.

**Independent Test**: Crear paciente y representante; solicitar, aprobar y activar la
representación; verificar acceso del representante; revocar y verificar denegación inmediata.

**Acceptance Scenarios**:

1. **Given** un paciente o responsable legal autenticado, **When** solicita una representación,
   **Then** la solicitud se registra con evidencia y estado pendiente.
2. **Given** una solicitud pendiente con evidencia verificada, **When** un agente de admisión
   autorizado la aprueba, **Then** la representación queda activa con fecha de inicio y fin.
3. **Given** una representación activa, **When** el representante consulta citas o resultados del
   paciente, **Then** el acceso se permite solo dentro del alcance otorgado.
4. **Given** una representación activa, **When** el paciente o responsable legal la revoca,
   **Then** las nuevas solicitudes se deniegan de inmediato y las sesiones activas pierden el
   acceso en un máximo de 60 segundos.
5. **Given** una representación vencida, **When** el representante intenta acceder, **Then** el
   acceso es denegado.
6. **Given** un representante autenticado, **When** intenta otorgar representación a un tercero,
   **Then** la operación es denegada (no existe delegación en cadena).

---

### User Story 4 - Auditoría de accesos y operaciones clínicas (Priority: P2)

Cada evento sensible (inicio y cierre de sesión, intento fallido, acceso a información clínica,
cambio de rol o permiso, otorgamiento o revocación de representación) se registra de forma
inmutable con usuario, fecha y hora en UTC, IP de origen, acción, recurso y resultado. Un auditor
autorizado puede consultar y filtrar esos registros.

**Why this priority**: Corresponde a HU13 y RF12, y al principio de trazabilidad forense de la
Constitución (ADR-002). Sin auditoría no se puede demostrar quién accedió a qué.

**Independent Test**: Ejecutar acciones sensibles; consultar la auditoría con un auditor;
verificar que cada evento tiene los campos obligatorios y que no puede alterarse ni eliminarse.

**Acceptance Scenarios**:

1. **Given** una acción sensible, **When** se ejecuta, **Then** se crea un registro de auditoría
   con usuario, timestamp UTC, IP de origen, acción, recurso y resultado.
2. **Given** un auditor autorizado, **When** consulta por rango de fechas, usuario, acción o
   recurso, **Then** obtiene la traza filtrada dentro de su alcance asignado.
3. **Given** un usuario sin permiso de auditoría, **When** intenta modificar o eliminar registros,
   **Then** la operación es denegada y auditada.
4. **Given** un intento de acceso no autorizado, **When** ocurre, **Then** queda registrado con el
   resultado "denegado".
5. **Given** un cambio de estado de un informe médico, **When** ocurre, **Then** se registran
   usuario responsable, timestamp UTC e IP de origen.

---

### User Story 5 - Administración de cuentas, roles y permisos (Priority: P3)

Un administrador crea, activa, desactiva y bloquea cuentas; asigna roles y permisos; revoca
sesiones. El sistema impide duplicados, evita la pérdida del último administrador y audita cada
cambio.

**Why this priority**: Corresponde a HU08 y RF11. Es necesaria para operar el sistema, pero depende
de las historias P1.

**Independent Test**: Crear una cuenta, asignar rol, deshabilitarla y verificar efectos; intentar
duplicar documento o correo; intentar quitar el último administrador.

**Acceptance Scenarios**:

1. **Given** un administrador, **When** crea una cuenta, **Then** el sistema rechaza documentos o
   correos duplicados y la cuenta queda inactiva hasta su activación.
2. **Given** un administrador, **When** asigna un rol, **Then** el cambio se audita y se aplica en
   la siguiente solicitud del usuario.
3. **Given** un administrador, **When** deshabilita una cuenta, **Then** todas sus sesiones se
   invalidan.
4. **Given** un usuario sin rol de administrador, **When** intenta asignar roles, **Then** la
   operación es denegada.
5. **Given** el último administrador activo, **When** intenta quitarse el rol, **Then** la
   operación es denegada para evitar el bloqueo total del sistema.

---

### Edge Cases

- Cuenta duplicada por documento o correo: rechazo con mensaje genérico, sin revelar si el dato ya
  existe.
- Sesiones simultáneas en varios dispositivos: permitidas y listadas; el usuario o el
  administrador pueden revocarlas.
- Cambio de contraseña: invalida todas las demás sesiones activas.
- Cuenta deshabilitada durante una sesión activa: la siguiente solicitud es denegada.
- Representación revocada durante una sesión activa: el acceso se deniega en un máximo de 60
  segundos.
- Paciente menor de edad: la representación se otorga al responsable legal con evidencia
  documentada.
- Cambio de rol durante una sesión activa: los permisos se reevalúan en la siguiente solicitud.
- Relojes desincronizados: la auditoría almacena UTC y la interfaz muestra la hora de America/Lima.
- IP de origen detrás de un proxy: se registra la IP observada por el sistema; solo se confía en
  proxies configurados.
- Ataque de fuerza bruta o *credential stuffing*: bloqueo por cuenta y limitación por IP; los
  eventos se auditan.
- Fijación de sesión: el identificador de sesión cambia después de la autenticación.
- Solicitud de recuperación de contraseña para correo inexistente: respuesta genérica y tiempo de
  respuesta similar.
- Representación vencida o revocada: no se permite ninguna operación nueva.
- Volumen alto de auditoría: consultas paginadas y filtradas; retención según política legal.
- Intento de eliminar o alterar un registro de auditoría: denegado y auditado.

## Requirements *(mandatory)*

### Functional Requirements

**Autenticación y sesión**

- **FR-001**: El sistema MUST autenticar a los usuarios con credenciales únicas y rechazar
  credenciales inválidas, cuentas deshabilitadas o bloqueadas.
- **FR-002**: El sistema MUST establecer una sesión solo después de una autenticación exitosa y
  entregar la credencial de sesión exclusivamente mediante una cookie segura, `HttpOnly`,
  `SameSite=Strict` y `Secure`; MUST NOT almacenar credenciales en `localStorage` ni
  `sessionStorage`.
- **FR-003**: El sistema MUST expirar las sesiones tras 15 minutos de inactividad y tras un máximo
  absoluto de 8 horas, y MUST invalidar la sesión en el servidor al cerrar sesión.
- **FR-004**: El sistema MUST invalidar todas las sesiones activas de un usuario cuando cambia su
  contraseña, se deshabilita su cuenta o un administrador lo solicita.
- **FR-005**: El sistema MUST bloquear temporalmente una cuenta tras cinco intentos fallidos
  consecutivos en 15 minutos, por 15 minutos, y MUST auditar cada intento.
- **FR-006**: El sistema MUST ofrecer recuperación de contraseña mediante un mecanismo de un solo
  uso con vigencia máxima de 30 minutos y MUST responder de forma genérica, sin revelar si la
  cuenta existe.
- **FR-007**: El sistema MUST exigir contraseñas de al menos 12 caracteres y MUST almacenarlas con
  un algoritmo de hash fuerte, con sal y unidireccional.
- **FR-008**: El sistema MUST exigir HTTPS estricto y HSTS en todas las comunicaciones
  cliente-servidor en producción.

**Autorización**

- **FR-009**: El sistema MUST aplicar control de acceso basado en roles con, como mínimo, los
  roles: Paciente, Representante autorizado, Agente de admisión, Personal de laboratorio, Personal
  de imágenes, Profesional validador, Profesional médico, Administrador y Auditor autorizado.
- **FR-010**: El sistema MUST denegar por defecto toda operación no autorizada y MUST aplicar el
  principio de mínimo privilegio.
- **FR-011**: El sistema MUST verificar la autorización por objeto: un paciente solo accede a sus
  propios datos; un representante solo a los pacientes con representación activa; el personal solo
  al alcance asignado.
- **FR-012**: El sistema MUST impedir el escalamiento de privilegios; solo un administrador
  autorizado puede asignar o retirar roles a los usuarios. La matriz Rol–Permiso es fija y no
  editable en esta versión.
- **FR-013**: El sistema MUST reevaluar los permisos en cada solicitud y MUST aplicar los cambios
  de rol o permiso en la siguiente solicitud del usuario.
- **FR-014**: El sistema MUST responder con mensajes genéricos ante recursos no autorizados o
  inexistentes, sin revelar su existencia.

**Representación**

- **FR-015**: El sistema MUST permitir que un paciente o su responsable legal solicite una
  representación, registrando la evidencia de autorización y el alcance otorgado.
- **FR-016**: El sistema MUST permitir que un agente de admisión autorizado verifique la evidencia
  y apruebe o rechace la solicitud; la representación MUST tener estados pendiente, activa,
  rechazada, revocada o vencida.
- **FR-017**: El sistema MUST limitar el acceso del representante al alcance otorgado y al período
  de vigencia de la representación.
- **FR-018**: El sistema MUST permitir que el paciente o responsable legal revoque la
  representación en cualquier momento; la revocación MUST aplicar de inmediato a nuevas
  solicitudes y en un máximo de 60 segundos a sesiones activas.
- **FR-019**: El sistema MUST impedir la delegación en cadena: un representante no puede otorgar
  representación a un tercero.
- **FR-020**: El sistema MUST vencer automáticamente la representación al alcanzar su fecha de fin.
- **FR-021**: El sistema MUST registrar la representación de menores o dependientes a nombre de su
  responsable legal, con la evidencia documentada correspondiente.

**Auditoría**

- **FR-022**: El sistema MUST registrar eventos de auditoría para: inicio y cierre de sesión,
  intento fallido, acceso a información clínica, cambio de rol o permiso, creación/deshabilitación
  de cuenta, otorgamiento/revocación de representación y consulta de auditoría.
- **FR-023**: Cada registro de auditoría MUST contener: identificador del evento, usuario
  responsable, acción, tipo e identificador del recurso, resultado, timestamp en UTC e IP de
  origen.
- **FR-024**: Los registros de auditoría MUST ser de solo adición; ningún usuario de la aplicación
  puede modificarlos o eliminarlos.
- **FR-025**: El sistema MUST permitir que un auditor autorizado consulte y filtre los registros
  dentro de su alcance asignado (módulos o pacientes), por rango de fechas, usuario, acción y
  recurso, con paginación.
- **FR-026**: El sistema MUST auditar también los accesos a la propia auditoría y los intentos
  denegados.
- **FR-027**: El sistema MUST registrar `usuario_id`, `timestamp` en UTC e `ip_origen` en toda
  modificación de estado de un informe médico, conforme al ADR-002.

**Administración**

- **FR-028**: El sistema MUST permitir que un administrador cree, active, desactive y bloquee
  cuentas, rechazando documentos o correos duplicados.
- **FR-029**: El sistema MUST permitir que un administrador asigne y retire roles a los usuarios,
  sin poder eliminar el último administrador activo. La matriz Rol–Permiso es fija y no editable
  en esta versión.
- **FR-030**: El sistema MUST permitir que un administrador revoque sesiones activas de un usuario.
- **FR-031**: El sistema MUST aplicar minimización de datos: solo se solicitan y almacenan los
  datos personales necesarios para la autenticación, autorización y auditoría.

### Security and Privacy Constraints

- **C-001**: Toda comunicación cliente-servidor MUST usar HTTPS estricto con HSTS.
- **C-002**: Las credenciales de sesión MUST residir en cookies `HttpOnly; SameSite=Strict;
  Secure`; MUST NOT usarse `localStorage` ni `sessionStorage` para tokens o datos clínicos.
- **C-003**: El sistema MUST aplicar mínimo privilegio y denegación por defecto en todos los
  recursos.
- **C-004**: Los registros de auditoría MUST ser inmutables y MUST conservarse según la política
  legal aplicable.
- **C-005**: Los mensajes de error MUST NOT revelar la existencia de cuentas, recursos o datos de
  pacientes.
- **C-006**: El sistema MUST limitar intentos por cuenta y por IP para mitigar fuerza bruta y
  *credential stuffing*.
- **C-007**: El identificador de sesión MUST cambiar después de la autenticación para mitigar
  fijación de sesión.
- **C-008**: Las solicitudes que cambian estado MUST estar protegidas contra CSRF.
- **C-009**: Los secretos y credenciales de infraestructura MUST NOT residir en el código fuente.
- **C-010**: El acceso a la auditoría MUST estar restringido al rol Auditor autorizado, dentro de
  su alcance asignado, y MUST ser auditado.

### Key Entities *(include if feature involves data)*

- **Usuario**: Persona con cuenta en el sistema. Atributos: identificador, tipo y número de
  documento, nombres, correo, teléfono, estado (activo, inactivo, bloqueado), roles asignados y
  último acceso.
- **Rol**: Conjunto predefinido de permisos. Atributos: código, nombre, descripción y permisos
  predefinidos (matriz fija no editable en esta versión).
- **Permiso**: Autorización sobre un recurso y una acción. Atributos: recurso, acción y alcance
  (global, por módulo o por paciente).
- **AlcanceAuditoría**: Delimitación de los registros que un auditor puede consultar. Atributos:
  auditor, tipo de alcance (módulo o paciente) y referencia del alcance.
- **Sesión**: Período de acceso autenticado. Atributos: usuario, inicio, último uso, expiración,
  IP de origen, agente de usuario y estado.
- **Representación**: Autorización de una persona para actuar en nombre de un paciente. Atributos:
  paciente, representante, alcance, evidencia, estado, fecha de inicio, fecha de fin, otorgado por
  y revocado por.
- **EventoAuditoría**: Registro inmutable de una acción sensible. Atributos: identificador, usuario,
  acción, recurso, resultado, timestamp UTC, IP de origen y metadatos.
- **Paciente**: Persona titular de los datos clínicos. Atributos: identificador, datos de
  identificación, responsable legal cuando corresponda y representaciones activas.
- **ResponsableLegal**: Persona que ejerce la representación legal de un paciente menor o
  dependiente. Atributos: identificación, vínculo y evidencia.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: El 95% de los usuarios legítimos completa el inicio de sesión en menos de 60
  segundos en su primer intento.
- **SC-002**: El 100% de los intentos de acceso a datos de otro paciente es rechazado y registrado
  en auditoría.
- **SC-003**: La revocación de una representación impide nuevas operaciones de inmediato y bloquea
  sesiones activas en un máximo de 60 segundos.
- **SC-004**: El 100% de los eventos sensibles definidos en FR-022 genera un registro de auditoría
  con todos los campos de FR-023.
- **SC-005**: El 0% de las credenciales de sesión se almacena en `localStorage` o `sessionStorage`
  (verificable por inspección del navegador).
- **SC-006**: El 100% de las sesiones expira según la política de FR-003.
- **SC-007**: El 100% de los intentos con contraseña incorrecta es rechazado y, tras cinco fallos
  en 15 minutos, la cuenta queda bloqueada.
- **SC-008**: Un auditor autorizado obtiene la traza completa de un paciente dentro de su alcance
  en menos de 2 minutos.
- **SC-009**: El 100% de las capacidades protegidas exige autenticación; solo el inicio de sesión,
  la recuperación de contraseña y el estado de salud del sistema son públicos.
- **SC-010**: Las pantallas de inicio de sesión, recuperación y administración de cuentas cumplen
  WCAG 2.2 AA y son operables solo con teclado.
- **SC-011**: El 0% de los casos de prueba de escalamiento de privilegios resulta exitoso.
- **SC-012**: El 90% de los usuarios completa una solicitud de representación en menos de 5
  minutos, cuando cuenta con la evidencia requerida.
- **SC-013**: El sistema mantiene una disponibilidad mensual del 99% durante el horario de
  operación definido.

## Assumptions

- Las cuentas son creadas y activadas por un agente de admisión o un administrador; el
  autorregistro público de pacientes queda fuera del alcance de esta versión.
- La verificación de identidad no se integra con RENIEC ni con otros servicios externos (RC07);
  se realiza con documentación presentada y validada por personal autorizado.
- La autenticación multifactor (MFA) y el inicio de sesión con proveedores externos (SSO) quedan
  fuera del alcance de esta versión; se consideran una evolución futura.
- La evidencia de representación se verifica documentalmente por un agente de admisión; la firma
  digital y la validación notarial en línea quedan fuera del alcance.
- La recuperación de contraseña se realiza por correo electrónico; una falla del servicio de
  correo no bloquea el inicio de sesión ni invalida operaciones ya confirmadas (patrón Outbox).
- La política de sesión es: 15 minutos de inactividad y 8 horas de duración absoluta.
- La política de contraseñas es: mínimo 12 caracteres, sin exigir composición obligatoria de tipos
  de caracteres, y rechazo de contraseñas comunes o comprometidas.
- La auditoría se almacena en UTC y se muestra en la zona horaria America/Lima.
- La retención de auditoría se define según la normativa aplicable; para esta versión se asume un
  mínimo de 5 años.
- El sistema es de un solo hospital; no se contempla multiinquilino.
- El catálogo de roles y la matriz Rol–Permiso son fijos para esta versión; el administrador asigna
  o retira roles a los usuarios, pero no crea roles ni modifica permisos. La creación de roles
  personalizados y la edición de la matriz quedan fuera del alcance.
- El auditor autorizado tiene un alcance asignado por módulo o paciente; no existe un rol de
  auditor global en esta versión.
- El entorno de producción exige HTTPS; el entorno local de desarrollo puede usar HTTP.
- Los datos personales se limitan a los necesarios para autenticación, autorización y auditoría.

### Dependencies

- `Docs/01-analisis-de-sistema/02-historias-de-usuario.md` (HU08, HU11, HU12, HU13).
- `Docs/01-analisis-de-sistema/03-requisitos-funcionales.md` (RF02, RF11, RF12, RF13).
- `Docs/01-analisis-de-sistema/04-atributos-de-calidad.md` (AC04, AC08).
- `Docs/01-analisis-de-sistema/05-restricciones.md` (RC03, RC07).
- `Docs/01-analisis-de-sistema/08-escenarios-atributos-calidad.md` (EQ-04, EQ-08).
- `.specify/memory/constitution.md` (Reglas 5, 7, 9; Principios I y IV).
- `Docs/02-arquitectura-software/adrs/ADR-002-enmienda-constitucional-auditoria-https-jwt.md`.
- Servicio de notificaciones asíncronas para recuperación de contraseña (patrón Outbox).

### Scope Boundaries

**Incluido**: autenticación, sesión, RBAC, autorización por objeto, representación, auditoría y
administración de cuentas, roles y permisos.

**Excluido**: autorregistro público, MFA, SSO, integración con RENIEC, firma digital, creación de
roles personalizados, y gestión de citas y resultados clínicos (features 002–007).
