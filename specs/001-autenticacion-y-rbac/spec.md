# Feature Specification: Autenticación, Autorización por Roles y Representación de Pacientes

**Feature Branch**: `001-autenticacion-y-rbac`

**Created**: 2026-11-07

**Estado**: Alcance base aprobado el 15 de noviembre de 2026. US3 actualizada el 16 de noviembre de 2026 con verificación automática y revisión excepcional por Admisión.

**Input**: User description: "001-autenticacion-y-rbac — autenticación segura, control de acceso por rol y por recurso, representación autorizada de pacientes y auditoría de accesos a información clínica."

## Clarifications

### Alcance de la revisión del 15 de noviembre

Esta funcionalidad establece quién puede entrar al sistema, sobre qué pacientes puede actuar y qué acciones se registran. Se evalúa contra la [constitución vigente 1.1.0](../../.specify/memory/constitution.md). La revisión de alcance toma en cuenta el [mensaje arquitectónico 013](../../.agents/inbox/antigravity-to-opencode.md) y conserva los identificadores de historias, requisitos y criterios de éxito.

| Historia | Resultado que se revisa | Origen |
|---|---|---|
| US1 · Sesión | Una persona con cuenta activa puede ingresar y cerrar sesión. Una credencial inválida, bloqueada o expirada impide el acceso. | RF02 |
| US2 · Permisos | La decisión considera el rol y la relación con el recurso en cada solicitud. | RF02, HU10 |
| US3 · Representación | Un apoderado actúa con su propia cuenta, dentro del alcance y vigencia de una autorización verificable y revocable. | RF13, HU10–HU12 |
| US4 · Auditoría | El auditor asignado puede reconstruir un acceso o cambio relevante y conocer su resultado. | RF12, HU13 |
| US5 · Cuentas | El administrador gestiona las cuentas desde la aplicación y asigna los roles predefinidos. El entorno arranca con cuentas iniciales y nueve roles fijos. | RF11, HU08 |

**Decisión de Jhony, 15 de noviembre de 2026.** La primera entrega incluye la pantalla de administración de cuentas y roles (US5, FR-028 a FR-030). Se conserva la precarga inicial del mensaje 013. A partir de ahí, el administrador puede incorporar personal y gestionar sus accesos desde la aplicación.

**Decisión sobre representación de menores y dependientes (16 de noviembre de 2026).** Para madre o padre de un menor, contrastar la identidad del adulto autenticado con la del menor mediante un verificador de filiación. Activar el vínculo únicamente cuando se confirme la relación y la facultad de representación según la política del hospital. Si el servicio solo verifica identidad, no está disponible o la tutela requiere otra evidencia, derivar a Admisión sin conceder acceso. El hospital determina la constancia admisible.

### Session 2026-11-07
- Q: ¿Cómo deben administrarse los permisos de los roles en esta versión? → A: Matriz fija por rol; el administrador solo asigna o retira roles a los usuarios.
- Q: ¿Qué alcance debe tener un auditor autorizado sobre los registros de auditoría? → A: Acceso a la traza completa de eventos de auditoría mediante consulta paginada y filtrada.

### Session 2026-11-11 (Auditoría Experta y Poda de Alcance)
- Q: ¿Cómo obtiene un paciente nuevo sus credenciales de acceso inicial a la web? → A: En ventanilla/admisión, al presentar su DNI y validar identidad (vía puerto `ValidadorIdentidadPort`/RENIEC), el sistema imprime la **Boleta de Atención** que contiene su código de cita, DNI y su clave temporal de primer acceso.
- Q: ¿Cómo se gestiona la representación legal de familiares (menores o ancianos)? → A: Vínculo relacional directo en base de datos (`paciente_id`, `representante_user_id`, `estado`); se elimina la cola de subida y validación documental notarial para mantener el sistema ligero y enfocado.
- Q: ¿Cómo se garantiza la inmutabilidad de la auditoría? → A: Mediante política SQL *append-only* en PostgreSQL (`REVOKE UPDATE, DELETE ON audit_events FROM hhrh_app`), eliminando algoritmos complejos de hash-chaining.
- Q: ¿Cómo se autentican los resultados que el paciente descarga? → A: Cada informe clínico publicado cuenta con la **Firma Digital del médico validador colegiado** (Ley N° 27269 / HU07).

## User Scenarios & Testing *(mandatory)*

### Recorrido público P00 — Presentación institucional

Acuerdo de Jhony del 17 de noviembre de 2026. La entrada pública del portal presenta información del Hospital Regional Docente de Las Mercedes a la población. Incluye presentación institucional, trayectoria o años de servicio, servicios proporcionados y un acceso «Iniciar sesión» en la esquina superior derecha en escritorio, visible también en móvil. Este acceso conduce a P01, desde donde cada usuario ingresa a la vista autorizada de su cuenta.

La fecha de fundación, antigüedad, servicios, fotografías y datos institucionales deben sustentarse en fuentes oficiales o material validado por el hospital. La antigüedad se calcula a partir de una fecha de fundación confirmada. Los datos sin verificar quedan pendientes en la documentación y se omiten del contenido público hasta contar con respaldo.

**Criterios de aceptación**

1. Al entrar al portal sin sesión, la persona puede consultar la presentación y los servicios sin autenticarse.
2. Al pulsar «Iniciar sesión», se abre P01 con los accesos de paciente y personal previstos en esta especificación.
3. P01 permite volver a la portada pública.
4. En escritorio y móvil, la navegación permite localizar la trayectoria, los servicios y el acceso a sesión.
5. La portada presenta información institucional verificada. La creación de cuentas conserva el recorrido asistido y administrativo definido en esta especificación.
6. El pie de página incluye el enlace «Libro de Reclamaciones», localizable en escritorio y móvil y operable con teclado. Su acceso desde la portada es público y conduce al canal oficial del Hospital Regional Docente de Las Mercedes, cuyo destino debe verificarse y documentarse antes de activar el enlace.
7. Mientras el destino oficial esté pendiente de verificación, la maqueta identifica el enlace como pendiente de activación. La entrega frontend contempla la derivación al canal institucional. La recepción, registro y seguimiento de reclamaciones corresponden al canal de destino.

**Ampliación acordada el 17 de noviembre de 2026.** El enlace del pie facilita que la población encuentre el canal institucional de reclamaciones. La portada utiliza el nombre «Libro de Reclamaciones» y una descripción neutral, como «Accede al canal oficial del hospital». Los requisitos, categorías y plazos del trámite proceden del canal oficial verificado.

La ficha visual se encuentra en [el catálogo de pantallas](../../documentacion_HRH/03-diseño-de-software/catalogo-pantallas-figma.md). La implementación frontend y la verificación del contenido permanecen pendientes.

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
3. **Dado** que una cuenta acumula cuatro intentos fallidos consecutivos en los últimos 15 minutos, **cuando** falla el quinto intento dentro de ese plazo, **entonces** la cuenta queda bloqueada por 15 minutos y el evento se audita.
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

Un paciente o su responsable legal vincula a una persona de confianza para que actúe en su
nombre (ej. padre gestionando a su hijo menor o tutor a un adulto mayor). El vínculo se
activa una vez verificada la facultad de quien lo otorga. El representante autorizado puede consultar citas y
descargar resultados del representado sin compartir contraseñas, y el titular puede revocar la
representación en cualquier momento.

**Why this priority**: Corresponde a HU10, HU11 y HU12 (RF13). Permite atender a dependientes sin
compartir credenciales, manteniendo la trazabilidad legal sin sobrecargar con burocracia documental.

**Independent Test**: Registrar paciente y representante con vínculo activo; verificar que el
representante acceda a los datos del paciente; revocar el vínculo y comprobar denegación inmediata.

**Acceptance Scenarios**:

1. **Dado** un titular identificado o un responsable legal acreditado para ese paciente, **cuando** otorga una representación válida, **entonces** quedan registrados el paciente, el representante, quién la autorizó, su alcance y su vigencia.
2. **Dada** una representación activa limitada a citas, **cuando** el representante solicita citas y luego resultados del mismo paciente, **entonces** solo se autoriza la consulta de citas. Los módulos asistenciales aplican esta decisión al entregar sus respectivos recursos.
3. **Given** una representación activa, **When** el titular la revoca, **Then** las nuevas solicitudes
   del representante se deniegan de inmediato.
4. **Given** una representación vencida, **When** el representante intenta acceder, **Then** el acceso
   es denegado.
5. **Given** un representante autenticado, **When** intenta delegar la representación a un tercero,
   **Then** la operación es denegada (prohibida la delegación en cadena).
6. **Dada** una persona autenticada que carece de facultad sobre un paciente, **cuando** intenta otorgarse representación indicando la identidad de ese paciente, **entonces** el sistema deniega la operación, mantiene los permisos existentes y registra el intento.
7. **Dada** una madre o un padre autenticado que solicita vincular a su hijo menor, **cuando** el verificador confirma la filiación y se acredita la facultad de representación, **entonces** el vínculo se activa en esa operación dentro del alcance y vigencia autorizados. Se audita la decisión. Si solo coinciden los datos del menor o falta evidencia, la solicitud queda pendiente de Admisión, sin acceso.
8. **Dada** una representación que ha sido revocada o vencida, **cuando** el apoderado intenta consultar las citas o descargar los resultados del dependiente, **entonces** el acceso es denegado de inmediato con error 403 Forbidden.

---

### User Story 4 - Auditoría inmutable de accesos clínicos (Priority: P2)

Cada evento sensible (inicio y cierre de sesión, intentos fallidos, consultas a información clínica,
cambios de rol y aprobación de informes) se registra de forma inmutable en PostgreSQL mediante
política *append-only*. El auditor autorizado puede consultar y filtrar esos registros sin riesgo de
alteración.

**Why this priority**: Corresponde a HU13 y RF12, y al principio de trazabilidad forense de la
Constitución (Ley N° 29733).

**Independent Test**: Ejecutar acciones sensibles; consultar la auditoría con cuenta de auditor;
verificar que cada evento tiene campos completos y que la base de datos rechaza cualquier `UPDATE` o `DELETE`.

**Acceptance Scenarios**:

1. **Given** una acción sensible, **When** se ejecuta, **Then** se inserta un registro en `audit_events`
   con usuario_id, timestamp UTC, IP de origen, acción, recurso y resultado.
2. **Given** un auditor autorizado, **When** consulta la auditoría, **Then** obtiene los registros
   paginados con filtros por fecha, usuario y acción.
3. **Given** cualquier usuario del sistema (incluido administradores), **When** intenta modificar o
   eliminar registros de auditoría, **Then** la base de datos rechaza la operación por permisos SQL.
4. **Given** un intento de acceso no autorizado a datos de otro paciente, **When** ocurre, **Then**
   queda auditado con resultado "denegado".
5. **Given** la aprobación de un informe médico, **When** el médico validador estampa su firma digital,
   **Then** quedan registrados el responsable, la hora UTC, la IP y los estados anterior y nuevo. La comprobación del recorrido clínico completo corresponde al módulo de validación.

---

### User Story 5 - Inicialización y gobierno de cuentas y roles (Priority: P3)

El administrador accede con una cuenta inicial. Desde la pantalla de administración puede consultar el estado de las cuentas, crearlas, activarlas, bloquearlas o desactivarlas, asignar o retirar roles predefinidos y revocar sesiones. Su rol administrativo por sí solo carece de acceso clínico.

**Why this priority**: Corresponde a HU08 y RF11. Provee el gobierno operativo de la plataforma sin
bloquear el desarrollo asistencial principal.

**Prueba del alcance base**: Iniciar sesión con una cuenta inicial activa, verificar las funciones que permite su rol e intentar acceder con el administrador a información clínica. El acceso clínico se deniega y queda registrado.

**Acceptance Scenarios**:

1. **Dado** el entorno inicializado, **cuando** se comprueban las cuentas habilitadas y sus permisos, **entonces** están disponibles las cuentas iniciales previstas y la matriz contiene los nueve roles definidos en FR-009.

2. **Given** un administrador autenticado, **When** asigna un rol permitido a un usuario, **Then** el
   cambio queda auditado y aplica en la siguiente solicitud.
3. **Given** un administrador, **When** suspende una cuenta, **Then** las sesiones activas de dicho
   usuario se invalidan de inmediato.
4. **Given** el último administrador activo, **When** intenta retirarse el rol, **Then** la operación
   es denegada para evitar el bloqueo del sistema.
5. **Dado** un trabajador que aún no tiene cuenta, **cuando** el administrador crea su cuenta inactiva con correo registrado, le asigna un rol predefinido y la activa, **entonces** recibe por correo un enlace de un solo uso para establecer su contraseña y después puede iniciar sesión con los permisos de su rol. **Canal aprobado por Jhony el 2026-11-26:** correo; no se envían contraseñas. El enlace caduca en un máximo de 30 minutos, usa el fragmento `#token=...` y no puede reutilizarse. La activación sin correo se rechaza; un fallo SMTP conserva el envío pendiente para reintento. Esta decisión corresponde al personal y no sustituye el procedimiento de pacientes en ventanilla.
6. **Dada** una cuenta con un documento ya registrado, **cuando** el administrador intenta crear otra con el mismo documento, **entonces** se rechaza el alta y se conserva una sola cuenta.
7. **Dado** un usuario con sesiones abiertas, **cuando** el administrador revoca sus sesiones desde la aplicación, **entonces** las credenciales de esas sesiones dejan de permitir operaciones protegidas.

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

### Aclaración de acceso del personal del 17 de noviembre de 2026

El personal inicia sesión mediante código institucional único y contraseña. El código identifica una cuenta, cuyos roles y alcances determinan la vista inicial y las operaciones permitidas. La especialidad se conserva como atributo independiente. El acceso abre directamente la interfaz autorizada con la identidad del trabajador visible.

En el prototipo frontend se usarán cinco cuentas ficticias, una por función actualmente disponible, con códigos de demostración PER-0001 a PER-0005 y contraseña de prueba Demo12345. Representan validación de laboratorio, validación de imágenes, carga de laboratorio, carga de imágenes y administración de agendas, respectivamente. Los códigos se resuelven mediante un registro de cuentas de prueba. Las credenciales desconocidas muestran un error genérico. Cerrar sesión o recargar requiere un nuevo ingreso para las vistas del personal, incluidas las entradas directas P07 y P08. El selector libre de perfiles se sustituye por el ingreso individual.

Este recorrido simula la sesión en memoria. La autenticación efectiva y la autorización de cada operación corresponden al backend en su etapa de integración. El diseño para trabajadores con varios roles queda pendiente de especificación antes de ampliar las cuentas de demostración.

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
- **FR-016**: Verificar primero por vía automática la relación del adulto autenticado con ese menor y su facultad de representación. Registrar el origen y la referencia de verificación, el alcance y la vigencia autorizados. La coincidencia de datos de identidad por sí sola no concede permisos. Si la facultad no puede resolverse automáticamente, un agente autorizado de Admisión aprueba o rechaza y registra su identidad y la constancia revisada. Mantener los estados pendiente, activa, rechazada, revocada y vencida.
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
  modificación de estado de un informe médico, además de los estados anterior y nuevo, conforme al [ADR-011](../../documentacion_HRH/02-arquitectura-software/adrs/ADR-011-enmienda-constitucional-auditoria-https-jwt.md).

**Administración desde la aplicación (FR-028–FR-030, primera entrega).** FR-031 aplica a toda la funcionalidad.

- **FR-028**: El sistema MUST permitir que un administrador cree, active, desactive y bloquee
  cuentas, rechazando documentos o correos duplicados.
- **FR-029**: El sistema MUST permitir que un administrador asigne y retire roles a los usuarios,
  sin poder eliminar el último administrador activo. La matriz Rol–Permiso es fija y no editable
  en esta versión.
- **FR-030**: El sistema MUST permitir que un administrador revoque sesiones activas de un usuario.
- **FR-031**: El sistema MUST aplicar minimización de datos: solo se solicitan y almacenan los
  datos personales necesarios para la autenticación, autorización y auditoría.

### Security and Privacy Constraints

- **C-001**: En producción, toda comunicación cliente-servidor debe usar HTTPS estricto con HSTS, según FR-008 y ADR-011.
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
- **SC-002**: El 100% de los intentos de acceso a un paciente fuera del alcance autorizado es rechazado y registrado
  en auditoría.
- **SC-003**: La revocación de una representación impide de inmediato nuevas solicitudes bajo ese vínculo. Las sesiones ya abiertas reflejan la pérdida de ese permiso en un máximo de 60 segundos. El acceso mediante un enlace de descarga emitido previamente se verifica en el recorrido de entrega de resultados (006).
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
- **SC-010**: Las pantallas de inicio de sesión, recuperación y administración de cuentas cumplen WCAG 2.2 AA y son operables con teclado.
- **SC-011**: El 0% de los casos de prueba de escalamiento de privilegios resulta exitoso.
- **SC-012**: El 90% de los usuarios completa una solicitud de representación en menos de 5
  minutos, cuando cuenta con la evidencia requerida.
- **SC-013**: El sistema mantiene una disponibilidad mensual del 99% durante el horario de
  operación definido.

## Assumptions

- Las cuentas de pacientes se originan en el registro asistido en ventanilla (al sacar cita médica), emitiendo la boleta física con DNI y clave temporal de primer acceso.
- Las cuentas iniciales habilitan el primer acceso. Las altas posteriores de personal se realizan desde la pantalla de administración.
- La validación de identidad por DNI y la verificación de filiación son comprobaciones distintas. En el proyecto académico ambas se simulan. La segunda debe distinguir confirmación suficiente, resultado no concluyente e indisponibilidad. No se presupone acceso real a datos familiares de RENIEC.
- La firma digital del médico validador se modela mediante el puerto `FirmaDigitalPort`, el cual opera con un adaptador simulado en pruebas académicas (`RC07`), delegando el flujo clínico a las features 004 a 006.
- La recuperación se solicita por correo electrónico. Si el correo está temporalmente caído, la solicitud conserva su respuesta genérica. La entrega del mensaje depende de que se recupere el servicio.
- La política de sesión es: 15 minutos de inactividad y 8 horas de duración absoluta.
- La política de contraseñas es: mínimo 12 caracteres, verificada con biblioteca local sin enviar datos a servicios externos.
- La auditoría se almacena en UTC y se muestra en la zona horaria America/Lima.
- Los roles son fijos (9 roles del hospital); el administrador solo asigna o retira roles a los usuarios, sin editar la matriz.
- El sistema es de un solo hospital (Hospital Regional Docente de Las Mercedes); no contempla multiinquilino.
- Los datos personales se limitan a los necesarios para autenticación, autorización y auditoría (Ley N° 29733).

### Dependencies

- `documentacion_HRH/01-analisis-de-sistema/02-historias-de-usuario.md` (HU08, HU10, HU11, HU12, HU13).
- `documentacion_HRH/01-analisis-de-sistema/03-requisitos-funcionales.md` (RF01, RF02, RF11, RF12, RF13).
- `documentacion_HRH/01-analisis-de-sistema/04-atributos-de-calidad.md` (AC04, AC08).
- `documentacion_HRH/01-analisis-de-sistema/05-restricciones.md` (RC01, RC03, RC07, RC08).
- `.specify/memory/constitution.md` (Reglas 1, 2, 3, 5, 7, 9, 10).

### Scope Boundaries

**Incluido en Feature 001**:
* Inicio de sesión seguro con DNI, cookies `HttpOnly`, protección CSRF y rotación de sesión.
* Control de acceso basado en los 9 roles fijos (`PACIENTE`, `MEDICO`, `AGENTE_ADMISION`, etc.).
* Seguridad por recurso: se comprueba la ficha del titular vinculada a su cuenta o una representación vigente con alcance suficiente.
* Representación directa: relación en base de datos para que un apoderado acceda a los datos de su representado.
* Registro inmutable de auditoría en modo *append-only* en PostgreSQL.
* Cuentas iniciales, nueve roles predefinidos y pantalla de administración de cuentas, roles asignados y sesiones según US5.

**Excluido de Feature 001 (Pertenece a Features 002 a 007)**:
* Gestión de citas médicas, agendas y prevención de doble reserva concurrente con Redis (Feature `002-reserva-citas`).
* Programación médica y turnos de especialistas (Feature `003-programacion-medica`).
* Carga, validación médica facultativa y sellado con firma digital del médico (Features `004`, `005` y `006`).
* Entrega y visor Canvas de imágenes en MinIO S3 (Feature `006-entrega-resultados-minio`).
* Búsqueda semántica con IA y pgvector (Feature `007-asistente-rag`).
* MFA/Biometría y firma digital en vivo con entidades certificadoras externas (RC07).
