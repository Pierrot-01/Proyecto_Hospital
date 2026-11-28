# Propuesta Técnica SDD: Circuito de Informes Externos Previamente Firmados y Autorizados

**Fecha:** 27 de noviembre de 2026  
**Director de Proyecto:** Jhony Alberto Sulca Mendoza  
**Proyecto:** Sistema Web para la Gestión de Citas Médicas y Entrega de Resultados (`Proyecto_HRH`)  
**Hospital:** Hospital Regional Docente de Las Mercedes (Chiclayo)  
**Marco metodológico:** SDD (Spec-Driven Development) · Clean Architecture · Constitución `v1.1.0`  
**Features relacionadas:** `004-carga-resultados-laboratorio`, `005-validacion-medica`, `006-entrega-resultados-minio`  
**Estado del documento:** **ARCHIVADA — FUERA DEL ALCANCE POR DECISIÓN DEL DIRECTOR (2026-11-27)**

> **Decisión vigente:** Jhony confirmó que la entrega será únicamente de resultados del propio hospital y que los informes traídos de otras instituciones no entrarán al sistema. No se implementarán las tablas, migraciones, endpoints, estados ni interfaces de esta propuesta. Las preguntas y referencias a aprobación pendiente que aparecen a continuación son antecedentes históricos, no decisiones abiertas ni tareas autorizadas. Se conserva el documento para trazabilidad; reabrir este alcance requeriría una nueva decisión explícita y reconciliación SDD. Véanse `specs/004-carga-resultados-laboratorio/spec.md` y el acuerdo de flujo actualizado.

---

> [!IMPORTANT]
> **Aviso de Gobernanza SDD:** Este documento es una **propuesta técnica pendiente de revisión y ratificación** por el Director de Proyecto (Jhony Alberto Sulca Mendoza). No modifica la Constitución (`v1.1.0`), no altera las especificaciones ni contratos aprobados de las Features `004`–`006`, y **no autoriza implementación de código ni migraciones** hasta contar con decisión explícita sobre las preguntas de la §10.
>
> **Distinción conceptual obligatoria (no confundir):**
> 1. **Informe clínico firmado externamente:** documento clínico emitido y autorizado por un profesional de una institución o sistema externo (p. ej., laboratorio referencial, centro de diagnóstico por imágenes conveniado, o sistema externo LIS/RIS).
> 2. **URL prefirmada de MinIO S3:** enlace HTTP temporal de 15 minutos (`900 s`) para descargar un binario desde `hospital-diagnostics`; **no** constituye firma clínica ni autorización médica.
> 3. **Sello HMAC interno (`005`):** sello `HMAC-SHA256` server-side + `qrPayload` (`HHRH|DOC|...`) generado exclusivamente cuando un médico interno del hospital (`doctors` con `CMP`) valida un estudio en el circuito interno; **nunca** debe atribuirse como autoría o validación clínica interna sobre un informe externo.

---

## 1. Problema y Fundamento Documental

- En [flujo-resultados-acuerdo-2026-11-17.md](../decisiones/flujo-resultados-acuerdo-2026-11-17.md#L29) se dejó constancia expresa:
  > *"Queda pendiente definir la recepción de informes previamente autorizados y firmados desde un sistema externo. Ese recorrido necesita precisar procedencia y verificación de la autorización existente antes de implementarlo."*
- En [specs/004-carga-resultados-laboratorio/spec.md](../../../specs/004-carga-resultados-laboratorio/spec.md#L31) se reitera que la recepción de informes previamente firmados y autorizados en otro sistema es una decisión pendiente que debe documentarse (incluyendo procedencia y verificación de la autorización) antes de implementarse.
- En [documentacion_HRH/01-analisis-de-sistema/05-restricciones.md](../../01-analisis-de-sistema/05-restricciones.md#L13) (**RC07**) se establece únicamente que en esta versión **no existe obligatoriedad de integración real** con HIS, LIS, RIS, RENIEC ni entidades certificadoras externas PKI. **RC07 no autoriza la publicación de firmas manuscritas escaneadas** ni reduce las exigencias de autenticidad.
- En el código actual (`apps/api/src/modules/diagnostics/`), todo resultado entra en `PENDIENTE_VALIDACION` y únicamente puede habilitarse para descarga mediante `AprobarResultadoUseCase`, que exige un médico interno (`doctors.id` + `CMP`) y emite un sello HMAC interno atribuyendo validación médica al facultativo interno. Usar ese circuito para informes externos distorsionaría la responsabilidad legal y la trazabilidad forense (Principio I y Regla 9 de la Constitución).
- **Alcance de la evidencia previa:** Ninguna prueba ejecutada hasta la fecha cubre informes externos. Las ejecuciones históricas del implementador (`2026-11-26`: `260` unitarias / `91` integración en diagnósticos y `261` unitarias / `95` integración en identidad) y la última evidencia independiente de Codex (`2026-11-26`: `263` unitarias y `5` integraciones de identidad, incluyendo 1 E2E en Chromium) corresponden exclusivamente al circuito interno e identidad y no constituyen una nueva ejecución global ni acreditan este circuito propuesto.

---

## 2. Matriz de Contraste (Documentación SDD vs. Código Actual)

| Aspecto | Requisito / Documento vigente | Implementación existente (`apps/api`) | Vacío o contradicción |
| :--- | :--- | :--- | :--- |
| **Quién incorpora un informe externo** | `004/spec.md` §4.4 separa `LABORATORIO` e `IMAGENES` y excluye `ADMINISTRADOR`; no define actor para recepción externa. | `LaboratoryController` (`@Roles('LABORATORIO')`) e `ImagingController` (`@Roles('IMAGENES')`). | **Vacío:** no está definido si incorporan `LABORATORIO`/`IMAGENES` según tipo de servicio o si otro rol asistencial puede recibirlo. |
| **Identificación de paciente, estudio y servicio** | `004/spec.md` US1/US2 exige DNI de paciente existente, servicio (`LABORATORIO`/`IMAGENES`), área/modalidad, código y nombre de examen. | `UploadLabResultSchema` y `UploadImagingStudySchema` validan `patientDocument`, `serviceType`, `area/modality`, `examCode`, `examName`. | **Vacío:** faltan metadatos de procedencia externa (entidad/establecimiento emisor, sistema de origen, código externo del estudio/informe y fecha de emisión externa). |
| **Procedencia y evidencia de autorización conservadas** | `flujo-resultados-acuerdo-2026-11-17.md` y `004/spec.md` exigen definir procedencia y verificación de autorización antes de implementar. | `diagnostic_results` no tiene columnas de procedencia externa, autor externo, colegiatura externa ni evidencia de verificación. | **Vacío:** imposible persistir origen externo, autor/firmante externo, tipo de firma recibida ni referencia de verificación. |
| **Quién verifica la evidencia y con qué facultad** | `005/spec.md` exige profesional competente (`VALIDADOR`/`MEDICO` con `CMP`) para autorizar publicación en el circuito interno. | `ValidationController` (`@Roles('VALIDADOR', 'MEDICO')`) ejecuta `AprobarResultadoUseCase`, que graba `validated_by_doctor_id` y firma HMAC como validador médico. | **Contradicción:** hoy no se distingue entre *validar clínicamente* un informe interno y *verificar procedencia/autorización* de un informe ya firmado afuera; usar `AprobarResultadoUseCase` atribuiría autoría/firma interna falsa al médico revisor. |
| **Firma escaneada vs. firma verificable** | `RC07` descarta integración PKI/CA en vivo en esta versión; `001/spec.md` y `005/spec.md` prohíben fingir verificaciones externas inexistentes. | No existe analizador de firma PDF (PAdES) ni diferenciación de tipo de firma recibida. | **Vacío:** un PDF con firma escaneada (imagen) no demuestra autenticidad por sí solo; no está decidido qué nivel de evidencia habilita publicación (solo verificación documental en origen/recepción vs. firma digital verificable). |
| **Evidencia ausente, insuficiente o no verificable** | `004/spec.md` US3 y `006/spec.md` US1.3 bloquean descarga mientras no exista autorización formal. | Todo estudio no `VALIDADO` queda bloqueado (`403`) para paciente/representante. | **Vacío:** falta regla específica de rechazo/observación de incorporación externa (`RECHAZADO_EXTERNO` / `OBSERVADO_RECEPCION`) y si se permite reenvío con evidencia completa. |
| **Cuándo se permite publicar o descargar** | `006/spec.md` habilita descarga solo tras autorización formal (`TTL = 900 s`, titular o representante con alcance `RESULTADOS`). | `ResultadoDiagnostico.puedeDescargarsePorPaciente()` retorna `true` únicamente si `estado === 'VALIDADO'`. | **Vacío:** no existe estado de publicación externa (`PUBLICADO_EXTERNO` / `AUTORIZADO_EXTERNO`) ni política para mostrar al paciente que el informe es de procedencia externa sin atribuirlo a un médico interno. |
| **Preservación de original, hash, autor externo y responsable de incorporación** | Constitución Principio I, Regla 6 y Regla 9 (`audit_events` inmutable). | `MinioStorageAdapter` guarda binario intacto con clave UUID por operación y `SHA-256` en vuelo; `uploaded_by_user_id` registra quien cargó. | **Parcial:** el binario y su `SHA-256` se preservan bien, pero faltan campos para `external_author_name`, `external_author_credential` (CMP/colegiatura externa), `external_issuer` y `verified_by_user_id` separado de `validated_by_doctor_id`. |
| **Duplicados, correcciones, auditoría y notificaciones** | `005/spec.md` US2.4 (inmutabilidad post-publicación), Regla 10 (`outbox` SMTP), `FR-022`/`FR-023` (auditoría). | No hay unicidad por código externo ni enlace entre versiones publicadas; `rectificar-resultado.usecase.ts` solo opera antes de publicar (`<> 'VALIDADO'`). | **Vacío:** falta política contra duplicados externos (reintentos de carga del mismo informe), manejo de enmiendas/fe de erratas de un informe externo ya publicado sin sobrescribirlo, eventos de auditoría dedicados y texto de notificación diferenciando origen externo. |

---

## 3. Flujo Propuesto y Responsabilidades

> **Principio rector:** Cargar un PDF que dice estar firmado **jamás** autoriza su publicación automática. Además, ningún médico o trabajador interno que verifica la recepción/procedencia se registra como autor clínico ni firmante del documento externo.

```mermaid
flowchart TD
    A["1. Recepción en servicio<br/>(LABORATORIO o IMAGENES)<br/>Carga multipart PDF original + metadatos de procedencia"] --> B["Estado: PENDIENTE_VERIFICACION_EXTERNA<br/>Descarga bloqueada para paciente (403)<br/>Archivo original inmutable en MinIO + SHA-256"]
    B --> C{"2. Verificación de procedencia<br/>y autorización externa<br/>(Actor según Decisión Q1)"}
    C -->|"Evidencia suficiente y consistente<br/>(paciente, servicio, emisor, autor externo, referencia)"| D["Estado: PUBLICADO_EXTERNO<br/>Registro de verified_by_user_id + constancia<br/>Sin firma HMAC interna ni validated_by_doctor_id<br/>Evento Outbox + Auditoría"]
    C -->|"Evidencia ausente, inconsistente<br/>o no verificable"| E["Estado: RECHAZADO_EXTERNO<br/>Motivo obligatorio (>=10 chars)<br/>Oculto al paciente, descarga bloqueada"]
    E -->|"Reenvío con evidencia o archivo corregido<br/>(mientras no haya sido publicado)"| B
    D --> F["3. Entrega segura (Feature 006)<br/>URL prefirmada MinIO 900 s<br/>Etiqueta visible: Informe de origen externo<br/>+ autor/entidad externa"]
    D -.->|"Si el centro externo emite enmienda posterior"| G["Nueva entidad vinculada<br/>supersedes_result_id = anterior<br/>(nunca se sobrescribe el publicado)"]
```

### Separación explícita de responsabilidades
1. **Autor / Firmante Externo (metadato de procedencia, no cuenta local):** profesional e institución externa que emitió y firmó el informe original (`external_issuer_name`, `external_author_name`, `external_author_license`, `external_issued_at`).
2. **Responsable de Incorporación (`uploaded_by_user_id`):** personal autorizado del servicio (`LABORATORIO` para análisis clínicos, `IMAGENES` para estudios de imágenes) que ingresa el archivo original intacto y los metadatos de procedencia. **No** asume autoría clínica ni habilita publicación.
3. **Responsable de Verificación de Procedencia/Autorización (`external_verified_by_user_id`):** actor competente (a ratificar en **Pregunta 1**) que contrasta que el documento corresponde al paciente, al servicio solicitado, a una fuente externa admisible y a una constancia de verificación de autorización. Queda registrado como **verificador de incorporación**, **nunca** como autor ni firmante médico (`validated_by_doctor_id = NULL`, `hmac_signature = NULL`).

---

## 4. Estados, Transiciones y Diferencias con el Flujo Interno

### 4.1 Estados propuestos (sin romper el circuito interno)
Se propone añadir un discriminador explícito `origin_type` (`'INTERNO' | 'EXTERNO'`, por defecto `'INTERNO'` para registros existentes) y mantener transiciones estrictamente separadas por origen:

- **Circuito `'INTERNO'` (ya implementado y verificado — sin cambios de comportamiento):**
  `PENDIENTE_VALIDACION` $\rightarrow$ `VALIDADO` (firma facultativa interna `doctors.id` + `HMAC-SHA256` + `qrPayload`) o `RECHAZADO` $\rightarrow$ rectificación $\rightarrow$ `PENDIENTE_VALIDACION`.
- **Circuito `'EXTERNO'` (propuesto):**
  - `PENDIENTE_VERIFICACION_EXTERNA`: estado inicial obligatorio tras la incorporación. Descarga bloqueada (`403`) para paciente/representante; visible en bandeja de verificación del servicio correspondiente y visible al paciente solo como *"En proceso de verificación"* sin enlace de descarga ni datos internos.
  - `PUBLICADO_EXTERNO`: estado terminal inmutable tras verificación aprobada. Habilita entrega en Feature `006` (`puedeDescargarsePorPaciente() === true` para `'VALIDADO'` o `'PUBLICADO_EXTERNO'`), conservando `validated_by_doctor_id = NULL` y `hmac_signature = NULL`, y exponiendo al paciente la procedencia y autoría externa.
  - `RECHAZADO_EXTERNO`: evidencia faltante, inconsistente o no verificable (motivo obligatorio $\ge 10$ caracteres). Oculto al paciente como estado/motivo interno; descarga bloqueada (`403`); permite corrección/reenvío por el servicio incorporador (con `expectedVersion`) regresando a `PENDIENTE_VERIFICACION_EXTERNA`.
  - `REEMPLAZADO_EXTERNO` *(sujeto a ratificación en Q4)*: estado terminal inmutable que adquiere un informe previamente `PUBLICADO_EXTERNO` únicamente cuando una enmienda enlazada (`supersedes_result_id`) es verificada y publicada. Queda estrictamente protegido contra cualquier edición, rectificación o nueva verificación (`409 Conflict`) y conserva intactos su binario original en MinIO y su hash `SHA-256`.

### 4.2 Diferencias clave frente al flujo interno (`004`–`006`)

| Dimensión | Circuito Interno (Implementado) | Circuito Externo (Propuesto) |
| :--- | :--- | :--- |
| `origin_type` | `'INTERNO'` | `'EXTERNO'` |
| Estado inicial | `PENDIENTE_VALIDACION` | `PENDIENTE_VERIFICACION_EXTERNA` |
| Acto de habilitación | Validación médica facultativa (`005`) con `doctors.id` + `CMP` + sello `HMAC-SHA256` + `qrPayload` | Verificación de procedencia, canal y evidencia de autorización por verificador habilitado en ese servicio (`external_verified_by_user_id`); **sin** `validated_by_doctor_id` ni sello HMAC interno |
| Estado entregable (`006`) | `VALIDADO` | `PUBLICADO_EXTERNO` *(versiones previas en `REEMPLAZADO_EXTERNO` según política de consulta §7.4)* |
| Responsabilidad clínica | Médico validador interno del hospital | Profesional e institución externa declarada en procedencia |
| Qué se firma/protege | Hash SHA-256 del PDF + HMAC institucional | Integridad binaria SHA-256 del archivo original recibido + auditoría encadenada inmutable de incorporación, verificación y enmiendas |

---

## 5. Matriz de Permisos Propuesta (Sobre los 9 Roles Fijos — FR-009)

No se crean roles nuevos ni se rompe la separación clínica/administrativa (`ADMINISTRADOR`, `AGENTE_ADMISION` y `AUDITOR` mantienen prohibido el acceso a binarios clínicos). **Toda operación de incorporación y de verificación queda estrictamente acotada al servicio diagnóstico autorizado del usuario (`LABORATORIO` o `IMAGENES`)**:

| Operación | `LABORATORIO` | `IMAGENES` | `VALIDADOR` / `MEDICO` (habilitado por servicio) | `PACIENTE` / `REPRESENTANTE` | `ADMINISTRADOR` / `AGENTE_ADMISION` / `AUDITOR` |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Incorporar informe externo de laboratorio | Permitido | `403` | `403` | `403` | `403` |
| Incorporar estudio externo de imágenes | `403` | Permitido | `403` | `403` | `403` |
| Corregir/reenviar externo en `PENDIENTE_VERIFICACION_EXTERNA` o `RECHAZADO_EXTERNO` | Solo `LABORATORIO` | Solo `IMAGENES` | `403` | `403` | `403` |
| Listar, previsualizar y aprobar/rechazar verificación externa | `403` *(salvo si Q1 autoriza doble control técnico del mismo servicio)* | `403` *(salvo si Q1 autoriza doble control técnico del mismo servicio)* | **Permitido solo para su servicio autorizado** (`LABORATORIO` o `IMAGENES`); `403` si el servicio no coincide o si `verifiedBy === uploadedBy` (auto-verificación) | `403` | `403` |
| Consultar y descargar en `PUBLICADO_EXTERNO` | Solo lectura operativa de su servicio | Solo lectura operativa de su servicio | Lectura clínica de su servicio | Titular o representante vigente con alcance `RESULTADOS` | `403` |
| Consultar / descargar versiones anteriores (`REEMPLAZADO_EXTERNO`) | Lectura histórica de su servicio (auditada) | Lectura histórica de su servicio (auditada) | Lectura/descarga histórica de su servicio (auditada) | Consulta de historial con aviso de sustitución *(descarga de versión sustituida sujeta a Q4)* | `AUDITOR`: solo eventos en `audit_events` (sin binarios). `ADMIN`/`ADMISIÓN`: `403` |
| Consultar eventos `EXTERNAL_RESULT_*` en auditoría | `403` | `403` | `403` | `403` | Solo `AUDITOR` dentro de su alcance (`audit_events`, sin binarios) |

> **Regla de alcance por servicio para verificadores:** Dado que la tabla actual `doctors` y `ValidationController` no asignan hoy un servicio diagnóstico (`LABORATORIO` vs. `IMAGENES`), la implementación deberá exigir habilitación explícita de servicio para el verificador (p. ej., tabla `diagnostic_verifier_scopes(user_id, service_type)`). Un verificador sin servicio habilitado o asignado a un servicio distinto al del estudio recibe **`403 Forbidden`** en listado, previsualización y verificación.

---

## 6. Evidencias Obligatorias, Firma Escaneada vs. Verificable, y Condiciones de Publicación / Rechazo

### 6.1 Evidencia de procedencia al incorporar (`multipart/form-data`)
1. Archivo PDF original intacto ($\le 10$ MB, magic bytes `%PDF`, cálculo de `SHA-256` en vuelo; más hasta 3 imágenes JPEG/PNG $\le 5$ MB si `serviceType = IMAGENES`).
2. Identificación del paciente (`patientDocument` validado contra tabla `patients`), servicio (`LABORATORIO`/`IMAGENES`), área/modalidad, código y nombre del examen.
3. Metadatos obligatorios de procedencia externa:
   - `externalIssuerName`: institución / laboratorio / centro de diagnóstico emisor.
   - `externalDocumentId`: identificador o código de informe del sistema/centro emisor.
   - `externalAuthorName`: nombre completo del profesional externo firmante.
   - `externalAuthorLicense`: colegiatura/habilitación del profesional externo (p. ej. `CMP-...`).
   - `externalIssuedAt`: fecha/hora de emisión del informe original (UTC ISO-8601, no futura).
   - `receptionChannel`: canal oficial o institucional por el cual ingresó el informe (`REFERENCIA_INSTITUCIONAL`, `PORTAL_EMISOR_VERIFICADO`, `CORREO_INSTITUCIONAL_CONVENIADO`, `ENTREGA_FISICA_CON_CARGO`).
   - `externalSignatureType`: clasificación descriptiva de la firma presente en el archivo recibido:
     - `'FIRMA_DIGITAL_EXTERNA_NO_VERIFICADA_EN_LINEA'`: el PDF declara firma digital/electrónica externa, pero **no** existe verificación criptográfica PKI/CA en vivo en esta versión.
     - `'FIRMA_MANUSCRITA_ESCANEADA'`: documento escaneado con firma manuscrita/sello visible (no verificable criptográficamente).
     - `'SIN_FIRMA_VISIBLE'`: inadmisible para publicación externa (debe rechazarse en incorporación o verificación).

> [!WARNING]
> **Límites de autenticidad y alcance de RC07 (política PENDIENTE DE APROBACIÓN):**
> - **RC07 no autoriza firmas escaneadas:** `RC07` únicamente establece que esta versión no exige integraciones reales con sistemas externos (HIS/LIS/RIS/PKI). No habilita por sí solo la publicación de documentos con firma manuscrita escaneada.
> - **Una referencia escrita o una firma visible NO demuestran autenticidad por sí solas:** ni una imagen de firma en el PDF ni un texto libre ingresado por el usuario prueban criptográficamente que el profesional externo firmó el documento ni que el archivo no fue alterado antes de su ingreso al hospital.
> - **Honestidad técnica obligatoria:** mientras no exista verificación criptográfica PKI/PAdES real ni integración autenticada con el sistema emisor, el sistema **jamás** etiquetará el informe como *"firma digital verificada oficialmente"*. La política sobre qué tipos de firma externa y qué nivel de respaldo institucional habilitan `PUBLICADO_EXTERNO` permanece **pendiente de aprobación del Director (Q2)**.

### 6.2 Qué comprueba el verificador y qué evidencia registra para pasar a `PUBLICADO_EXTERNO`
1. **Precondiciones técnicas y de control:**
   - El registro está en `PENDIENTE_VERIFICACION_EXTERNA` y coincide `expectedVersion` (control optimista concurrente).
   - El verificador (`verified_by_user_id`) tiene rol autorizado (Q1), **está habilitado para el `service_type` exacto del estudio** (`LABORATORIO` o `IMAGENES`) y **es distinto** de `uploaded_by_user_id` (`403` ante servicio incorrecto o auto-verificación).
   - El archivo original existe íntegro en MinIO (`statObject` + `SHA-256` inalterado) y `externalSignatureType` cumple la política que apruebe el Director en Q2 (`SIN_FIRMA_VISIBLE` siempre rechazado).
2. **Comprobaciones obligatorias que realiza el verificador antes de aprobar:**
   - Coincidencia exacta del paciente (DNI y nombres en el PDF vs. `patients`), del servicio y del examen solicitado.
   - Integridad visual y legibilidad completa del informe original (sin páginas faltantes ni tachaduras).
   - Correspondencia de la institución emisora, el profesional externo y su colegiatura/habilitación declarada.
   - **Contraste del canal y respaldo de procedencia:** verificación de que el informe ingresó por un canal institucional admisible (`receptionChannel`) y cuenta con respaldo verificable (hoja de referencia/contrarreferencia, cargo de recepción institucional, validación en portal/código del emisor o confirmación trazable del establecimiento emisor).
3. **Evidencia estructurada que queda persistida en `diagnostic_external_metadata` y `audit_events`:**
   - `verificationMethod`: método de contraste aplicado (`CONTRASTE_CODIGO_EMISOR`, `VERIFICACION_CARGO_OFICIAL`, `CONFIRMACION_ESTABLECIMIENTO_EMISOR`, `VERIFICACION_CANAL_CONVENIADO`).
   - `verificationReference`: identificador trazable del respaldo comprobado ($\ge 10$ caracteres, p. ej., N° de hoja de referencia, N° de cargo o código de consulta del portal emisor).
   - `checklistConfirmed`: confirmación estructurada de los puntos comprobados (paciente, servicio, emisor/autor, integridad visual y canal de procedencia).
   - `evidenceAttachmentKey` *(opcional o mandatorio según defina el Director en Q2)*: constancia de recepción/contraste archivada en el bucket `hhrh-evidence` con su `SHA-256`.

### 6.3 Condiciones de rechazo (`RECHAZADO_EXTERNO`)
- Falta evidencia de procedencia o de canal institucional, el respaldo no es contrastable, el documento no coincide con paciente/servicio, es ilegible o su tipo de firma incumple la política aprobada.
- Exige `rejectionReason` ($\ge 10$ caracteres). Mantiene descarga bloqueada (`403`) y oculta la observación interna al paciente.

---

## 7. Tratamiento de Duplicados, Enmiendas, Inmutabilidad y Visibilidad Histórica

### 7.1 Identidad documental estable y solución PostgreSQL anti-duplicados (independiente del estado y versión)
Para evitar que al reemplazar `v1` por `v2` el código del documento quede libre y permita abrir una cadena duplicada, se separa la **identidad lógica del documento externo** de cada **versión cargada**:

1. **Tabla de identidad documental estable `external_diagnostic_documents`** (una sola fila por cadena lógica, independiente del estado y de cuál sea la versión vigente):
   - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
   - `patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE RESTRICT`
   - `service_type diagnostic_service_type NOT NULL`
   - `external_issuer_name VARCHAR(150) NOT NULL`
   - `external_issuer_norm VARCHAR(150) NOT NULL` (`trim` + espacios colapsados + `lower`)
   - `canonical_document_id VARCHAR(100) NOT NULL`
   - `canonical_document_id_norm VARCHAR(100) NOT NULL` (`trim` + `upper`)
   - Claves únicas en la propia tabla:
     - `UNIQUE (id, patient_id, service_type)` y `UNIQUE (id, patient_id, external_issuer_norm)` (para FKs compuestas).
     - `UNIQUE (patient_id, external_issuer_norm, canonical_document_id_norm)` (**incondicional**, nunca se libera al pasar `v1` a `REEMPLAZADO_EXTERNO` ni al cambiar de versión).
2. **Tabla de códigos del documento y adendas `external_diagnostic_document_codes`** (soporta códigos alternativos de adendas sin permitir cadenas duplicadas):
   - `external_document_chain_id UUID NOT NULL`
   - `patient_id UUID NOT NULL`
   - `external_issuer_norm VARCHAR(150) NOT NULL`
   - `external_document_id VARCHAR(100) NOT NULL`
   - `external_document_id_norm VARCHAR(100) NOT NULL`
   - `is_canonical BOOLEAN NOT NULL DEFAULT FALSE`
   - FK compuesta `(external_document_chain_id, patient_id, external_issuer_norm) REFERENCES external_diagnostic_documents(id, patient_id, external_issuer_norm) ON DELETE CASCADE`.
   - **Índice único incondicional en una sola tabla:**
     ```sql
     CREATE UNIQUE INDEX uq_ext_doc_codes_identity
       ON external_diagnostic_document_codes (patient_id, external_issuer_norm, external_document_id_norm);
     ```
   - **Efecto garantizado en PostgreSQL:**
     - Al incorporar `v1` (carga inicial), dentro de la misma transacción se crea la fila en `external_diagnostic_documents` y se registra su código canónico en `external_diagnostic_document_codes`. Dos cargas iniciales concurrentes del mismo `(patient_id, external_issuer_norm, external_document_id_norm)` producen exactamente un `201` y un error `23505` mapeado a **`409 Conflict`** (compensando en MinIO el archivo rechazado).
     - Si `v1` fue `RECHAZADO_EXTERNO`, la corrección se realiza mediante `PUT /api/v1/diagnostics/external/results/:id/file` sobre esa misma identidad; intentar abrir otra cadena vía `POST` inicial responde `409 Conflict`.
     - Tanto el código original de `v1` como cualquier código alternativo de adenda registrado en `v2` quedan ligados permanentemente a `external_document_chain_id`, **sin depender del estado ni de la versión vigente**.

### 7.2 Enmiendas / Fe de erratas pertenecientes a la misma identidad y control concurrente
1. **Pertenencia a la identidad documental y códigos alternativos de adenda:**
   - Toda enmienda se incorpora indicando `supersedes_result_id = <id_de_la_version_publicada_vigente>` y hereda obligatoriamente el mismo `external_document_chain_id` (validado mediante FK compuesta `(external_document_chain_id, patient_id, service_type)` y `SELECT ... FOR UPDATE` sobre `external_diagnostic_documents` para serializar toda la cadena sin deadlocks).
   - **Mismo código externo (`v2.doc_id_norm === v1.doc_id_norm`):** ya pertenece a la misma `external_document_chain_id`; se permite crear `v2` dentro de esa cadena sin colisionar con el índice de identidad.
   - **Código alternativo de adenda (p. ej. `LAB-2026-001-ADD1`):** se inserta como alias (`is_canonical = FALSE`) en `external_diagnostic_document_codes` bajo la misma `external_document_chain_id`. Si ese código alternativo ya perteneciera a otra cadena del mismo paciente/emisor, `uq_ext_doc_codes_identity` rechaza con `409 Conflict`. Si luego alguien intenta incorporar ese código alternativo como carga inicial nueva, también recibe `409 Conflict`.
   - Se valida que el padre esté en `PUBLICADO_EXTERNO` y que el nuevo PDF no tenga el mismo `report_hash_sha256` que el padre (`422` si es binario idéntico).
2. **Prevención de reemplazos concurrentes (índices en una sola tabla `diagnostic_external_metadata`):**
   - `diagnostic_external_metadata` incluye `result_id PK`, `external_document_chain_id`, `version_number` (`>= 1`, con `UNIQUE (external_document_chain_id, version_number)`), `supersedes_result_id`, `is_pending_verification`, `is_current_published` e `is_rejected`, con:
     - `CHECK ((version_number = 1 AND supersedes_result_id IS NULL) OR (version_number > 1 AND supersedes_result_id IS NOT NULL))`
     - `CREATE UNIQUE INDEX uq_ext_meta_one_pending_per_chain ON diagnostic_external_metadata (external_document_chain_id) WHERE is_pending_verification = TRUE;` (a lo sumo una verificación pendiente simultánea por cadena).
     - `CREATE UNIQUE INDEX uq_ext_meta_one_published_per_chain ON diagnostic_external_metadata (external_document_chain_id) WHERE is_current_published = TRUE;` (a lo sumo una versión `PUBLICADO_EXTERNO` vigente por cadena).
     - `CREATE UNIQUE INDEX uq_ext_meta_single_successor ON diagnostic_external_metadata (supersedes_result_id) WHERE supersedes_result_id IS NOT NULL AND is_rejected = FALSE;` (un informe publicado solo puede tener un sucesor no rechazado).
   - Dos solicitudes concurrentes de enmienda sobre el mismo padre producen exactamente un `201` y un `409 Conflict` (con compensación S3).
3. **Promoción atómica al aprobar la verificación de la enmienda (`v2` reemplaza `v1`):**
   - Dentro de una sola transacción `DiagnosticsUnitOfWork` (tomando `SELECT ... FOR UPDATE` sobre `external_diagnostic_documents` de la cadena):
     1. Verifica que el padre (`supersedes_result_id`) siga en `PUBLICADO_EXTERNO` (`is_current_published = TRUE`); de lo contrario aborta con `409 Conflict`.
     2. Transiciona `v1` de `PUBLICADO_EXTERNO` $\rightarrow$ `REEMPLAZADO_EXTERNO` y actualiza `is_current_published = FALSE` (preservando intactos su archivo en MinIO, su `SHA-256` y su evidencia previa).
     3. Transiciona `v2` de `PENDIENTE_VERIFICACION_EXTERNA` $\rightarrow$ `PUBLICADO_EXTERNO` y actualiza `is_pending_verification = FALSE`, `is_current_published = TRUE`.
     4. La identidad en `external_diagnostic_documents` y todos sus códigos en `external_diagnostic_document_codes` permanecen intactos y activos: cualquier intento posterior (o concurrente) de incorporar nuevamente el documento original o el código de adenda como carga inicial falla con **`409 Conflict`**.
     5. Registra ambos eventos inmutables en `audit_events` (`EXTERNAL_RESULT_SUPERSEDED` y `EXTERNAL_RESULT_PUBLISHED`) y encola la notificación Outbox indicando que existe una versión actualizada del informe externo.

### 7.3 Correcciones antes de publicar e inmutabilidad post-publicación y post-reemplazo
- **Antes de publicar (`PENDIENTE_VERIFICACION_EXTERNA` o `RECHAZADO_EXTERNO`):** se permite corrección/reenvío por el servicio incorporador mediante `PUT .../file` con `expectedVersion`, claves S3 únicas por `operationId` y separación estricta pre-commit / post-commit ya verificada en `rectificar-resultado.usecase.ts`. Al reenviar un `RECHAZADO_EXTERNO`, vuelve a `PENDIENTE_VERIFICACION_EXTERNA` (`is_rejected = FALSE`, `is_pending_verification = TRUE`) bajo la misma `external_document_chain_id`.
- **Inmutabilidad absoluta de `PUBLICADO_EXTERNO` y `REEMPLAZADO_EXTERNO`:**
  - Toda operación de rectificación, nueva verificación, rechazo o sobrescritura exige guarda SQL `WHERE status IN ('PENDIENTE_VERIFICACION_EXTERNA', 'RECHAZADO_EXTERNO')` (excluyendo expresamente `'VALIDADO'`, `'PUBLICADO_EXTERNO'` y `'REEMPLAZADO_EXTERNO'`) $\rightarrow$ **`409 Conflict`**.
  - Ningún archivo original ni registro en `PUBLICADO_EXTERNO` o `REEMPLAZADO_EXTERNO` se elimina ni se sobrescribe en MinIO.

### 7.4 Quién puede consultar y descargar versiones anteriores (`REEMPLAZADO_EXTERNO`)
- **Personal asistencial y verificadores autorizados del servicio (`LABORATORIO`/`IMAGENES` de su servicio y verificadores habilitados en ese servicio):** pueden consultar la cadena completa de versiones y descargar/previsualizar versiones en `REEMPLAZADO_EXTERNO` para contraste clínico o trazabilidad, registrando cada acceso en `audit_events` (`CLINICAL_DATA_DOWNLOAD` / `EXTERNAL_RESULT_HISTORICAL_VIEW`).
- **Paciente y representante legal vigente con alcance `RESULTADOS`:** ven la versión vigente (`PUBLICADO_EXTERNO`) como resultado principal y un aviso trazable de historial si hubo sustituciones; si además pueden descargar el PDF de una versión `REEMPLAZADO_EXTERNO` (marcado como sustituido) o solo consultar el metadato de sustitución y descargar únicamente la versión vigente queda sujeto a ratificación explícita del Director en **Q4**.
- **`AUDITOR`:** consulta únicamente eventos, referencias y hashes `SHA-256` en `audit_events` (nunca binarios).
- **`ADMINISTRADOR` y `AGENTE_ADMISION`:** `403 Forbidden`.

---

## 8. Impacto Técnico Propuesto (Reutilizando Arquitectura Existente)

Sin nuevas dependencias, sin servicios externos ni arquitectura paralela:

- **Modelo de datos (nueva migración aditiva `0014_external_diagnostic_reports.sql`, conservando 100% de datos existentes):**
  - En `diagnostic_results`: añadir `origin_type` (`'INTERNO' | 'EXTERNO'`, `NOT NULL DEFAULT 'INTERNO'`), ampliar `diagnostic_status` con `'PENDIENTE_VERIFICACION_EXTERNA'`, `'PUBLICADO_EXTERNO'`, `'RECHAZADO_EXTERNO'` y `'REEMPLAZADO_EXTERNO'` (si Q4 aprueba enmiendas enlazadas), y añadir restricción `UNIQUE (id, patient_id, service_type, uploaded_by_user_id)` para FK compuesta.
  - Nueva tabla `diagnostic_verifier_scopes` (`user_id`, `service_type`, `PRIMARY KEY (user_id, service_type)`): restringe qué servicio diagnóstico (`LABORATORIO` / `IMAGENES`) puede verificar cada profesional autorizado.
  - Nueva tabla de identidad estable `external_diagnostic_documents` (`id PK`, `patient_id`, `service_type`, `external_issuer_name`, `external_issuer_norm`, `canonical_document_id`, `canonical_document_id_norm`, con `UNIQUE (patient_id, external_issuer_norm, canonical_document_id_norm)` incondicional) y tabla de códigos/adendas `external_diagnostic_document_codes` (`external_document_chain_id`, `patient_id`, `external_issuer_norm`, `external_document_id`, `external_document_id_norm`, `is_canonical`, con `uq_ext_doc_codes_identity` incondicional sobre `(patient_id, external_issuer_norm, external_document_id_norm)`).
  - Nueva tabla satélite de versión `diagnostic_external_metadata`: `result_id PK`, `external_document_chain_id` (FK compuesta a `external_diagnostic_documents`), `patient_id`, `service_type`, `uploaded_by_user_id` (FK compuesta a `diagnostic_results`), `version_number` (`UNIQUE (external_document_chain_id, version_number)`), `external_document_id`, `external_author_name`, `external_author_license`, `external_issued_at`, `reception_channel`, `external_signature_type`, `supersedes_result_id` (`REFERENCES diagnostic_results(id) ON DELETE RESTRICT`), `is_pending_verification`, `is_current_published`, `is_rejected`, `verified_by_user_id`, `verified_at`, `verification_method`, `verification_reference`, `checklist_confirmed`, `evidence_attachment_key`, con `CHECK (verified_by_user_id IS NULL OR verified_by_user_id <> uploaded_by_user_id)` y los índices únicos parciales `uq_ext_meta_one_pending_per_chain`, `uq_ext_meta_one_published_per_chain` y `uq_ext_meta_single_successor`.
- **API REST (`diagnostics-api.openapi.yaml` + `packages/contracts/src/diagnostics/`):**
  - `POST /api/v1/diagnostics/external/results` (`multipart/form-data`, reutilizando `diagnostics-multipart.parser.ts` y `MinioStorageAdapter`, admitiendo `supersedesResultId` opcional para enmiendas).
  - `PUT /api/v1/diagnostics/external/results/:id/file` (`multipart/form-data` + `expectedVersion`, solo en `PENDIENTE_VERIFICACION_EXTERNA` o `RECHAZADO_EXTERNO`).
  - `GET /api/v1/diagnostics/external/pending` y `GET /api/v1/diagnostics/external/:id/preview` (TTL `300 s`, filtrados y validados por `service_type` autorizado del verificador).
  - `POST /api/v1/diagnostics/external/:id/verify` (`action: 'APPROVE' | 'REJECT'`, `expectedVersion`, `verificationMethod`, `verificationReference`, `checklistConfirmed` o `rejectionReason`).
  - En `GET /api/v1/diagnostics/results/patient/:patientId` (`006`): añadir `originType`, `externalIssuerName`, `externalAuthorName`, `externalAuthorLicense`, `supersedesResultId` y estado de vigencia (opcionales/nulos en internos), manteniendo intactos `GET .../download` y `GET .../assets/:assetId/download` (`TTL = 900 s`).
- **Auditoría y Outbox (`DiagnosticsUnitOfWork` existente):**
  - Eventos inmutables en `audit_events`: `EXTERNAL_RESULT_UPLOADED`, `EXTERNAL_RESULT_RECTIFIED`, `EXTERNAL_RESULT_PUBLISHED`, `EXTERNAL_RESULT_REJECTED`, `EXTERNAL_RESULT_SUPERSEDED` (registrando `uploadedBy`, `verifiedBy`, `serviceType`, `externalIssuer`, `externalDocumentId`, `reportHashSha256`, `receptionChannel`, `verificationMethod`, `verificationReference`, `supersedesResultId`, IP y UTC).
  - Evento `DIAGNOSTIC_RESULT_PUBLISHED` en `outbox` en la misma transacción ACID, con texto de correo indicando que el informe disponible es de procedencia externa verificada (sin exponer datos clínicos sensibles).
- **Frontend (`apps/web`, etapa posterior):**
  - Formulario de incorporación externa en vistas de servicio, bandeja de verificación filtrada por servicio del verificador y diferenciada de la firma médica interna, y distintivo visual *"Informe de origen externo"* con autor e institución externa en la bandeja del paciente (sin mostrarlo como firmado por un médico interno).

---

## 9. Criterios de Aceptación y Pruebas Requeridas (Solo tras Aprobación)

1. **Incorporación y verificación autorizada:** `LABORATORIO`/`IMAGENES` sube PDF original (`multipart/form-data`) con metadatos de procedencia y canal $\rightarrow$ `201`, `PENDIENTE_VERIFICACION_EXTERNA`, `SHA-256` exacto, descarga bloqueada (`403`). Luego verificador habilitado en ese mismo servicio y distinto de quien cargó aprueba con `verificationMethod`, `verificationReference` y `checklistConfirmed` $\rightarrow$ `200`, `PUBLICADO_EXTERNO`, `validated_by_doctor_id = NULL`, `hmac_signature = NULL`, evento `outbox`, y descarga por paciente verificada byte a byte y por `SHA-256`.
2. **Denegación por rol, servicio incorrecto, paciente inexistente y auto-verificación:**
   - `ADMINISTRADOR`, `AGENTE_ADMISION`, `AUDITOR`, `PACIENTE` denegados (`403`).
   - `LABORATORIO` intentando incorporar `IMAGENES` (y viceversa) $\rightarrow$ `403`.
   - Verificador habilitado solo para `LABORATORIO` intentando listar, previsualizar o aprobar/rechazar un informe externo de `IMAGENES` (y viceversa), o sin servicio asignado $\rightarrow$ `403`.
   - Auto-verificación (`verifiedBy === uploadedBy`) $\rightarrow$ `403` (respaldada además por `CHECK` en PostgreSQL).
   - Paciente inexistente $\rightarrow$ `404`.
3. **Evidencia ausente, insuficiente o fuera de política:** falta de emisor/autor/código externo/canal, `SIN_FIRMA_VISIBLE` (o firma escaneada si Q2 la rechaza), `verificationMethod`/`verificationReference` vacíos o checklist incompleto (`422`), rechazo con motivo $<10$ caracteres (`422`), o rechazo válido (`RECHAZADO_EXTERNO`) marcando `is_pending_verification = FALSE` e `is_rejected = TRUE` (sin liberar la identidad documental para nuevas cadenas) y manteniendo descarga bloqueada y motivo oculto al paciente.
4. **Duplicados, enmiendas y concurrencia real en PostgreSQL:**
   - Dos cargas iniciales simultáneas con el mismo `(patient_id, external_issuer_norm, external_document_id_norm)` $\rightarrow$ una `201` y otra `409` con compensación S3.
   - Carga inicial sobre un documento ya `PUBLICADO_EXTERNO` sin `supersedes_result_id` $\rightarrow$ `409`.
   - Enmienda válida con `supersedes_result_id` perteneciente a la misma identidad documental (con el mismo código externo o con código alternativo de adenda, binario distinto) $\rightarrow$ `201`; dos enmiendas simultáneas sobre el mismo padre $\rightarrow$ una `201` y otra `409` con compensación S3.
   - Al verificar y publicar la enmienda `v2`, `v1` pasa atómicamente a `REEMPLAZADO_EXTERNO` (`is_current_published = FALSE`) y ambos binarios originales y hashes permanecen intactos en MinIO/PostgreSQL.
   - **Escenario obligatorio post-reemplazo:** publicar `v1` $\rightarrow$ publicar `v2` que reemplaza a `v1` (tanto con el mismo código como con código alternativo de adenda) $\rightarrow$ intentar incorporar nuevamente el documento (o el código de adenda) como carga inicial $\rightarrow$ **rechazar con `409 Conflict`, incluso bajo concurrencia**, sin crear cadenas duplicadas y compensando el objeto en MinIO.
   - Verificación vs. rectificación concurrente con `expectedVersion` $\rightarrow$ una gana y otra `409`.
5. **Fallos de almacenamiento, transacción y notificación:** fallo de MinIO no deja filas en PostgreSQL; fallo de `outbox`/auditoría revierte transacción y compensa S3 sin tocar archivos vigentes; fallo SMTP no revierte `PUBLICADO_EXTERNO` y reintenta vía `OutboxWorker`.
6. **Inmutabilidad post-publicación/post-reemplazo y no regresión:** intento de rectificar, rechazar o volver a verificar un `PUBLICADO_EXTERNO` o un `REEMPLAZADO_EXTERNO` responde `409`; consulta/descarga de versiones `REEMPLAZADO_EXTERNO` respeta exactamente la matriz de §7.4; las suites existentes del circuito interno `004`–`006` e identidad permanecen en verde sin alteraciones.

---

## 10. Preguntas Concretas para el Director de Proyecto (Compuerta de Decisión)

Para desbloquear la actualización de `spec.md`, `plan.md`, contratos OpenAPI/Zod, `tasks.md` y la implementación backend, se solicita decisión expresa del Director sobre estos **4 puntos concretos**:

1. **¿Quién debe verificar la procedencia y autorizar la publicación de un informe externo, siempre dentro del servicio correspondiente (`LABORATORIO` o `IMAGENES`)?**
   - *Opción 1A:* Un profesional `VALIDADOR` o `MEDICO` habilitado en ese servicio (y distinto de quien cargó el archivo), registrando únicamente verificación de procedencia y autorización externa (sin figurar como autor ni firmante médico).
   - *Opción 1B:* Un segundo trabajador del mismo servicio (`LABORATORIO` / `IMAGENES`), distinto de quien cargó, mediante doble control técnico.
   - *Qué cambia:* Define los roles permitidos en `diagnostic_verifier_scopes` y en el endpoint de verificación.

2. **Política de autenticidad y evidencia (pendiente de aprobación; RC07 no autoriza firmas escaneadas):** ¿Qué documentos externos y qué respaldo mínimo permiten pasar a `PUBLICADO_EXTERNO` mientras no exista verificación criptográfica PKI/PAdES en línea?
   - *Opción 2A:* Permitir `FIRMA_DIGITAL_EXTERNA_NO_VERIFICADA_EN_LINEA` y `FIRMA_MANUSCRITA_ESCANEADA` **únicamente** cuando exista verificación estructurada de canal institucional (`receptionChannel` + `verificationMethod` + `verificationReference` + checklist + constancia adjunta opcional/obligatoria en `hhrh-evidence`), dejando visible al paciente que la autenticidad se basa en verificación documental de recepción y **no** en firma digital PKI verificada en línea. Rechazar siempre `SIN_FIRMA_VISIBLE`.
   - *Opción 2B:* Rechazar `FIRMA_MANUSCRITA_ESCANEADA` y admitir solo `FIRMA_DIGITAL_EXTERNA_NO_VERIFICADA_EN_LINEA` con verificación documental de canal/código del emisor (mismo aviso honesto de ausencia de PKI en línea).
   - *Opción 2C:* Exigir verificación criptográfica PKI/PAdES real o integración directa con el sistema emisor antes de permitir publicación externa (bloqueando `PUBLICADO_EXTERNO` hasta contar con esa infraestructura).
   - *Qué cambia:* Define qué `externalSignatureType` pueden publicarse, si `evidenceAttachmentKey` es obligatorio y si el flujo puede publicar en la versión actual.

3. **¿Cómo se controlará la validez de la institución emisora externa?**
   - *Opción 3A:* Metadatos estructurados obligatorios (`externalIssuerName`, `externalDocumentId`, `externalAuthorName`, `externalAuthorLicense`, `receptionChannel`) contrastados por el verificador.
   - *Opción 3B:* Catálogo cerrado administrable de entidades externas conveniadas en base de datos (requiere tabla y CRUD administrativo previo).
   - *Qué cambia:* Define si se añade un catálogo administrable de emisores antes de incorporar informes.

4. **Enmiendas/fe de erratas sobre informes ya publicados (`REEMPLAZADO_EXTERNO`) y descarga de versiones anteriores por el paciente:**
   - *Opción 4A:* Habilitar enmiendas enlazadas (`supersedes_result_id`) pasando el informe previo a `REEMPLAZADO_EXTERNO` (inmutable), donde el paciente descarga únicamente la versión vigente y ve el aviso de historial (mientras el personal asistencial autorizado puede descargar ambas versiones con auditoría).
   - *Opción 4B:* Igual que 4A, pero permitiendo al paciente/representante descargar también la versión `REEMPLAZADO_EXTERNO` claramente marcada como *"Sustituida"*.
   - *Opción 4C:* No implementar estado `REEMPLAZADO_EXTERNO`; cada corrección entra como un registro independiente bloqueando toda edición del anterior.
   - *Qué cambia:* Define los estados finales, el encadenamiento `supersedes_result_id` y si el paciente puede descargar PDFs sustituidos.
