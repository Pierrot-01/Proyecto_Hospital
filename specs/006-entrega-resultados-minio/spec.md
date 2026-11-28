# Feature Specification: Entrega Segura de Resultados y Visor de Diagnóstico en MinIO

**Feature Branch**: `006-entrega-resultados-minio`  
**Feature ID**: `006`  
**Created**: 2026-11-15  
**Status**: Aprobado (Compuerta 1 Superada)  
**Hospital**: Hospital Regional Docente de Las Mercedes (Chiclayo)  
**Author / Project Director**: Jhony Alberto Sulca Mendoza  
**Architectural System**: Sistema Web para la Gestión de Citas Médicas y Entrega de Resultados (UNSCH · IS-488)

---

## 1. Contexto y Problema Asistencial

En el Hospital Regional Docente de Las Mercedes de Chiclayo, miles de pacientes ambulatorios acuden mensualmente a consulta médica y se realizan exámenes diagnósticos.  
El problema tradicional es que, tras sacarse sangre o tomarse una radiografía, los pacientes se ven obligados a:
1. **Regresar presencialmente al hospital** días después exclusivamente para recoger una hoja de papel o una placa física.
2. **Formar colas en ventanillas de archivo** saturando el área de Admisión.
3. **Exponer su privacidad:** La entrega de sobres impresos corre el riesgo de manipulación por terceros sin trazabilidad de quién abrió el sobre.

Esta especificación formaliza el módulo de **Entrega Segura de Resultados**. Permite que el paciente titular y sus apoderados directos acreditados (Feature 001) consulten su historial de análisis clínicos y estudios radiológicos validados (Feature 005), descarguen los informes PDF mediante **URLs pre-firmadas temporales de MinIO S3 con 15 minutos de vigencia**, e interactúen con un **visor web accesible en HTML5 Canvas a 60 FPS** para explorar sus radiografías o ecografías con herramientas de zoom y contraste sin saturar su plan de datos móviles ni la red del hospital.

---

### Relación con la autorización facultativa

Según el acuerdo del 17 de noviembre de 2026, la descarga se habilita después de la revisión y autorización definidas en la Feature 005. La entrega digital corresponde al acceso del paciente o representante autorizado al informe disponible. El médico tratante utiliza posteriormente ese informe en la atención clínica. La comunicación de una observación interna vuelve al servicio responsable para su corrección.

En el prototipo frontend, estos pasos se simulan con datos de prueba. La integración de firma, persistencia, correo y autorización del servidor se verificará en la etapa correspondiente. Véase [el acuerdo de flujo de resultados](../../documentacion_HRH/06-metodologia-sdd/decisiones/flujo-resultados-acuerdo-2026-11-17.md).

## 2. Historias de Usuario Cubiertas

- **HU03 (Consultar y descargar resultados diagnósticos):** Como paciente o apoderado autorizado, quiero consultar y descargar mis resultados médicos validados en formato digital, para contar con mis informes clínicos sin necesidad de acudir físicamente al hospital.
- **HU10 (Acceso por representación de dependientes):** Como apoderado legal o familiar (padre/tutor), quiero consultar y descargar los resultados médicos de mi menor hijo o dependiente vinculado sin requerir que el menor tenga cuenta propia.
- **RF09 (Consulta y descarga segura de resultados):** El sistema debe permitir consultar y descargar de forma segura los resultados publicados mediante enlaces temporales de acceso restringido.
- **RF12 (Auditoría de acceso a información clínica):** El sistema debe registrar una pista de auditoría inmutable cada vez que un paciente o apoderado visualice o descargue un informe clínico.

---

## 3. Escenarios de Usuario y Criterios de Aceptación (Given / When / Then)

### User Story 1 — Bandeja de Resultados del Paciente y Dependientes (Priority: P1)

El paciente autenticado (o su apoderado acreditado) visualiza la lista cronológica de sus exámenes diagnósticos organizados por área (Laboratorio e Imágenes).

**Independent Test**: Iniciar sesión como paciente con un estudio pendiente y otro publicado. Verificar que el pendiente aparece con la etiqueta «En proceso de validación médica», sin enlace de descarga ni detalles internos del informe. Descargar el informe publicado. Tras la aprobación médica del primer estudio, volver a consultar la bandeja y comprobar que su informe ya se puede descargar. Verificar el orden del más reciente al más antiguo y limitar la consulta al titular o dependiente acreditado.

**Acceptance Scenarios**:
1. **Given** un paciente autenticado, **When** accede a su bandeja de resultados, **Then** el sistema muestra los pendientes con la etiqueta «En proceso de validación médica». Para los estudios validados, muestra fecha, especialidad, médico firmante, tipo de estudio y estado de disponibilidad.
2. **Given** un padre de familia autenticado con dependientes vinculados en la Feature 001, **When** selecciona a su menor hijo en el conmutador de pacientes, **Then** el sistema presenta los resultados médicos específicos del dependiente con trazabilidad de que se accede bajo rol de apoderado.
3. **Given** un estudio que aún se encuentra en estado `PENDIENTE_VALIDACION` o `RECHAZADO`, **When** el paciente consulta su portal, **Then** el sistema no ofrece enlace de descarga ni expone detalles internos del informe hasta que sea formalmente aprobado por el médico.

---

### User Story 2 — Generación Segura de Enlaces de Descarga Temporal (Priority: P1)

Para evitar la exposición de enlaces públicos permanentes a datos de salud en internet, la descarga se realiza mediante URLs pre-firmadas de corta vigencia emitidas contra MinIO S3 (**Regla 9 de la Constitución / Ley N° 29733**).

**Independent Test**: Solicitar la descarga de un informe en PDF de "Hemograma Completo"; verificar que la API genera un enlace firmado con caducidad exacta de 900 segundos (15 minutos); intentar usar el enlace después de los 15 minutos y comprobar que MinIO rechaza la solicitud (`403 Forbidden - Request has expired`).

**Acceptance Scenarios**:
1. **Given** un paciente o apoderado autorizado solicitando la descarga de un resultado publicado, **When** invoca el endpoint `GET /api/v1/diagnostics/results/:id/download`, **Then** la API verifica titularidad, genera una URL pre-firmada contra MinIO S3 con expiración a 15 minutos (900 s), registra el evento en auditoría y responde con un JSON estructurado (`{ downloadUrl, expiresInSeconds: 900 }`) para gestión ágil en la interfaz.
2. **Given** una URL pre-firmada cuya vigencia de 15 minutos ha expirado, **When** un usuario intenta reutilizar el enlace, **Then** el motor MinIO S3 deniega la descarga exigiendo solicitar una nueva URL desde la sesión autenticada.
3. **Given** un usuario autenticado intentando solicitar la descarga del resultado de un tercero sin tener vínculo de apoderado activo, **When** envía la solicitud, **Then** la API deniega la operación con error `403 Forbidden` (o `404 Not Found`) y registra el intento de acceso no autorizado en auditoría.

---

### User Story 3 — Visor Web Interactivo de Imágenes Diagnósticas (Priority: P1)

Para estudios de Rayos X, Ecografía y Tomografía, el paciente puede examinar las placas representativas directamente en el navegador web mediante un visor HTML5 Canvas accesible a 60 FPS sin descargar archivos binarios completos ni requerir software especializado.

**Independent Test**: Abrir un estudio de "Radiografía de Tórax"; interactuar con los controles de zoom (hasta 3x), inversión de contraste negativo/positivo y rotación a 90°; verificar que la interacción es fluida a 60 FPS y responde a controles accesibles por teclado.

**Acceptance Scenarios**:
1. **Given** un estudio radiológico validado con imágenes clave adjuntas, **When** el paciente presiona el botón *"Ver Placa / Imagen"*, **Then** el sistema abre el visor interactivo renderizando la imagen optimizada sobre un lienzo Canvas con controles de brillo, contraste y zoom.
2. **Given** un usuario navegando exclusivamente con teclado, **When** accede al visor de imágenes, **Then** todos los controles (zoom in/out, restablecer, rotar) poseen foco visible, roles semánticos (`role="toolbar"`, `aria-label`) y atajos de teclado accesibles (WCAG 2.2 AA).
3. **Given** un estudio radiológico con informe e imágenes, **When** el paciente lo solicita, **Then** el sistema permite descargar tanto el informe médico oficial en PDF como cada placa radiológica en su formato nativo (JPEG/PNG) mediante URLs prefirmadas independientes de 15 minutos para consulta de segunda opinión.

---

### User Story 4 — Revocación Inmediata de Apoderados (Priority: P1)

Si la representación de un apoderado fue revocada en la Feature 001, cualquier intento posterior de consultar o generar nuevos enlaces de descarga para ese paciente es denegado de forma instantánea.

**Acceptance Scenarios**:
1. **Given** un vínculo de representación revocado en PostgreSQL, **When** el ex-apoderado intenta solicitar la lista de resultados o generar una nueva URL pre-firmada del dependiente, **Then** la API deniega el acceso de inmediato con código `403 Forbidden`.

---

### User Story 5 — Trazabilidad Forense de Acceso a Información de Salud (Priority: P2)

Toda solicitud de previsualización, generación de enlace de descarga o apertura de visor se registra en la tabla inmutable `audit_events` (Ley N° 29733 de Protección de Datos Personales).

**Acceptance Scenarios**:
1. **Given** la generación exitosa de un enlace de descarga, **When** se entrega la respuesta al cliente, **Then** se inserta un registro en `audit_events` con: `actor_user_id`, `patient_id`, `result_id`, tipo de evento `CLINICAL_DATA_DOWNLOAD`, fecha/hora UTC, dirección IP y navegador utilizado.

---

## 4. Requisitos No Funcionales y Restricciones Arquitectónicas

1. **Liberación de Ancho de Banda del Backend (Descarga Directa S3):**  
   El backend NestJS **no actúa como proxy de descarga** de gigabytes de archivos. El backend solo autentica y firma la URL; la transferencia del archivo binario ocurre directamente entre el navegador del paciente y el motor MinIO S3, garantizando que el servidor de aplicaciones soporte cientos de descargas simultáneas sin saturar sus hilos de red.
2. **Tiempo de Vida de Enlaces (TTL Seguro):**  
   Las URLs pre-firmadas expiran obligatoriamente en **15 minutos (900 segundos)** para impedir que enlaces compartidos por descuido queden accesibles de forma permanente en historiales de chat o correos electrónicos.
3. **Rendimiento del Visor Web (60 FPS):**  
   El visor de imágenes diagnósticas utiliza aceleración por hardware WebGL / HTML5 Canvas para manipular transformaciones matriciales (zoom, pan, contraste) sin tirones visuales, garantizando una experiencia fluida a 60 cuadros por segundo en computadoras y dispositivos móviles.
4. **Accesibilidad e Inclusión (WCAG 2.2 AA):**  
   Navegación completa por teclado, contraste semántico en modo oscuro/claro y lectores de pantalla compatibles para pacientes con discapacidad visual o motora.

---

## 5. Casos Límite y Matriz de Errores

| Caso Límite | Comportamiento Esperado | Código HTTP |
| :--- | :--- | :---: |
| Intento de descargar estudio de tercero no vinculado | Denegación inmediata sin revelar existencia del estudio | `404 Not Found` / `403 Forbidden` |
| Intento de descarga de resultado en estado `PENDIENTE_VALIDACION` | Rechazo indicando que el informe requiere aprobación médica | `403 Forbidden` |
| Expiración de la URL prefirmada tras 15 minutos | Rechazo directo emitido por MinIO S3 | `403 Forbidden (Request has expired)` |
| Intento de acceso por apoderado revocado | Denegación automática verificada contra PostgreSQL | `403 Forbidden` |
| Fallo temporal de conexión con el cluster MinIO | Respuesta de error de infraestructura controlada | `502 Bad Gateway` |
| Archivo ausente en el bucket físico S3 | Registro de anomalía en auditoría y respuesta formal | `404 Not Found` |

## Delimitación de alcance ratificada — 2026-11-27

Por decisión expresa de Jhony, las Features 004–006 se limitan a resultados generados por los servicios del propio hospital y autorizados por el circuito interno. No se incorporan informes de otras instituciones ni se construye historial médico externo. La propuesta de informes externos queda archivada, sin implementación y sin bloquear la entrega actual. Se mantienen las URLs prefirmadas de MinIO para descargar resultados propios. Véase la aclaración vigente en specs/004-carga-resultados-laboratorio/spec.md.

