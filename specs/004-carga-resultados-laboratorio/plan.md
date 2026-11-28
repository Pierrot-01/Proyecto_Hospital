# Implementation Plan: Carga de Resultados de Laboratorio e Imágenes Diagnósticas

**Feature Branch**: `004-carga-resultados-laboratorio` | **Fecha**: 2026-11-15 | **Especificación aprobada**: [spec.md](spec.md)  
**Input**: Feature specification from `/specs/004-carga-resultados-laboratorio/spec.md`  
**Director del Proyecto**: Jhony Alberto Sulca Mendoza  
**Sistema**: Sistema Web para la Gestión de Citas Médicas y Entrega de Resultados (Hospital Las Mercedes)

---

## 1. Summary

Implementar el módulo asistencial de **Carga e Ingesta de Resultados Diagnósticos** (Laboratorio e Imágenes) del Hospital Regional Docente de Las Mercedes:
1. **Ingesta Desacoplada en MinIO S3 (Regla 6 de la Constitución):**  
   Los archivos binarios pesados (informes analíticos PDF e imágenes diagnósticas JPEG/PNG) se transmiten directamente al bucket privado de Object Storage `hospital-diagnostics`, garantizando que la base de datos PostgreSQL 16 nunca almacene blobs binarios pesados.
2. **Integridad Criptográfica en Streaming:**  
   Cálculo en memoria del hash SHA-256 en vuelo mientras el archivo es transmitido a MinIO, protegiendo la CPU del backend y almacenando el checksum inmutable en PostgreSQL.
3. **Control de Acceso y Estado de Ingesta:**  
   Todo resultado cargado nace en estado obligatorio `PENDIENTE_VALIDACION`. El sistema bloquea en el backend cualquier intento de descarga por parte del paciente o su apoderado hasta que el médico facultativo correspondiente firme y valide el estudio en la Feature 005.
4. **Soporte para Imágenes Clave (RC05 y RC06):**  
   Ingesta estructurada para Radiología (Rayos X), Ecografía y Tomografía (TAC) mediante un informe PDF y hasta 3 imágenes representativas optimizadas ($\le 5$ MB cada una), evitando la necesidad de un servidor PACS/DICOM sobredimensionado.
5. **Rectificación Auditada en Borrador:**  
   Permite al personal técnico corregir o sustituir un archivo subido erróneamente mientras se encuentre en estado `PENDIENTE_VALIDACION`, registrando la trazabilidad forense del cambio en la tabla inmutable `audit_events`.

---

## 2. Technical Context

**Language/Version**: TypeScript 5.x en modo `strict`; Node.js 22 LTS.  
**Arquitectura**: Clean Architecture en Monolito Modular NestJS Fastify (`apps/api/src/modules/diagnostics/`).

**Dependencias Principales**:
- **Backend (`apps/api`)**: NestJS (Fastify adapter), `@fastify/multipart` (carga eficiente por streaming), `minio` (S3 SDK oficial), `drizzle-orm`, `drizzle-kit`, `nestjs-pino`, `zod`.
- **Frontend (`apps/web`)**: React 19, Vite, Radix UI Primitives, Dropzone accesible, Motion, TanStack Query v5, Zod, CSS Tokens institucionales.
- **Contratos Compartidos (`packages/contracts`)**: Esquemas Zod para metadatos de carga, validación de tipos MIME y respuestas de ingestión.
- **Almacenes**:
  - **MinIO S3**: Bucket privado `hospital-diagnostics` con cifrado en reposo y retención por carpetas (`lab/` e `imaging/`).
  - **PostgreSQL 16**: Tablas `diagnostic_results` y `diagnostic_assets` para metadatos, punteros S3, hashes SHA-256 y pistas de auditoría append-only.

---

## 3. Constitution & Golden Rules Check

| Regla / Principio | Cómo lo cumple este plan | Estado |
| :--- | :--- | :---: |
| **I. Integridad clínica y privacidad** | Cero fuga de resultados: el estado `PENDIENTE_VALIDACION` bloquea la emisión de URLs prefirmadas a pacientes y apoderados. | **PASS** |
| **II. Dominio TS puro (Regla 3)** | Entidades `ResultadoDiagnostico`, `EstudioImagen` y Value Objects `HashSha256`, `MimeType` en TypeScript puro sin dependencias de NestJS ni MinIO. | **PASS** |
| **III. Contract-First y Type Safety (Regla 7)** | Contratos Zod en `packages/contracts/src/diagnostics/` validan metadatos y extensiones permitidas. Prohibido `any`. | **PASS** |
| **IV. Diseño de Autor y Accesibilidad (Regla 2 y 5)** | Formularios de carga accesibles por teclado (drag & drop accesible, indicador de progreso y foco semántico WCAG 2.2 AA). | **PASS** |
| **V. Binarios Fuera de la BD (Regla 6)** | **Principio central:** 100% de los PDFs e imágenes se almacenan en MinIO S3. PostgreSQL almacena únicamente metadatos, hashes y `objectKey`. | **PASS** |
| **VI. Límites de Tamaño y Formato (RC05 y RC06)** | PDFs máx. 10 MB (`application/pdf`); imágenes máx. 5 MB (`image/jpeg`, `image/png`), máximo 3 imágenes por estudio. | **PASS** |
| **VII. Sin fugas de memoria (Regla 8)** | Streaming de subida con cálculo de SHA-256 en chunks sin acumular buffers completos en RAM. | **PASS** |
| **VIII. Auditoría Inmutable (Regla 9 / Ley N° 29733)** | Cada subida o rectificación registra en `audit_events`: laboratorista, paciente, SHA-256 del binario, fecha UTC e IP. | **PASS** |
| **IX. Separación Estricta de Roles (RBAC)** | `LABORATORIO` solo sube análisis clínicos; `IMAGENES` solo sube placas y ecografías; `ADMINISTRADOR` no tiene acceso a binarios de salud. | **PASS** |
| **Compuerta 1. Clarify** | Resuelto: Búsqueda rápida por DNI del paciente y rectificación auditada en estado `PENDIENTE_VALIDACION`. | **PASS** |
| **Compuerta 2. Plan Review** | Ratificado por Jhony Alberto Sulca Mendoza el 15 de noviembre de 2026. Ingesta S3, integridad SHA-256 y bloqueo prematuro aprobados. | **PASS** |

---

## 4. Software Architecture & Component Design

```mermaid
flowchart TD
    subgraph Client["Frontend: React 19 + Radix UI + CSS Tokens"]
        UI_LabUpload["LabUploadPage (Carga de PDFs Analíticos)"]
        UI_ImgUpload["ImagingUploadPage (Informe + 3 Imágenes Clave)"]
        UI_Dropzone["AccessibleDropzone (Streaming con barra de progreso)"]
    end

    subgraph API["Backend: NestJS Fastify (Clean Architecture)"]
        subgraph Presentation["Presentation Layer (Controladores)"]
            Ctrl_Lab["LabResultsController (/lab/results)"]
            Ctrl_Img["ImagingResultsController (/imaging/studies)"]
        end

        subgraph Application["Application Layer (Casos de Uso)"]
            UC_UploadLab["CargarResultadoLaboratorioUseCase"]
            UC_UploadImg["CargarEstudioImagenUseCase"]
            UC_Replace["RectificarArchivoBorradorUseCase"]
        end

        subgraph Domain["Domain Layer (TypeScript Puro)"]
            Ent_Res["ResultadoDiagnostico (Entity)"]
            VO_Hash["HashSha256 (Value Object)"]
            VO_Mime["MimeTypePermitido (Value Object)"]
            Pol_Limit["PoliticaLimitesArchivo (Domain Policy)"]
        end

        subgraph Infrastructure["Infrastructure Layer"]
            Adapter_S3["MinioStorageAdapter (Object Storage S3)"]
            Repo_Diag["ResultadoDrizzleRepository (PostgreSQL 16)"]
            Audit_Adp["AuditService (Append-Only SHA-256)"]
        end
    end

    UI_LabUpload --> Ctrl_Lab
    UI_ImgUpload --> Ctrl_Img
    UI_Dropzone --> Ctrl_Lab
    UI_Dropzone --> Ctrl_Img

    Ctrl_Lab --> UC_UploadLab
    Ctrl_Lab --> UC_Replace
    Ctrl_Img --> UC_UploadImg
    Ctrl_Img --> UC_Replace

    UC_UploadLab --> Pol_Limit
    UC_UploadLab --> Adapter_S3
    UC_UploadLab --> Repo_Diag
    UC_UploadLab --> Audit_Adp

    UC_UploadImg --> Pol_Limit
    UC_UploadImg --> Adapter_S3
    UC_UploadImg --> Repo_Diag
    UC_UploadImg --> Audit_Adp
```

---

## 5. Esquema Relacional de Base de Datos (PostgreSQL 16 + Drizzle)

Se incorporan las siguientes tablas para la gestión de estudios diagnósticos:

```sql
CREATE TYPE diagnostic_type AS ENUM ('LABORATORIO', 'IMAGENES');
CREATE TYPE diagnostic_status AS ENUM (
  'PENDIENTE_VALIDACION', -- Recién subido por técnico / laboratorista
  'VALIDADO',             -- Aprobado y firmado por médico especialista (Feature 005)
  'PUBLICADO',            -- Disponible para consulta y descarga del paciente
  'RECHAZADO'             -- Observado por el médico validador con motivo
);

-- 1. Tabla Principal de Resultados Diagnósticos
CREATE TABLE IF NOT EXISTS diagnostic_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
  uploaded_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  diagnostic_type diagnostic_type NOT NULL,
  subcategory VARCHAR(80) NOT NULL, -- ej. 'Hematología', 'Bioquímica', 'Radiología'
  study_name VARCHAR(150) NOT NULL,  -- ej. 'Hemograma Completo', 'Radiografía de Tórax AP'
  status diagnostic_status NOT NULL DEFAULT 'PENDIENTE_VALIDACION',
  
  -- Puntero S3 al informe principal en PDF
  report_object_key TEXT NOT NULL UNIQUE,
  report_sha256 CHAR(64) NOT NULL,
  report_mime_type VARCHAR(100) NOT NULL DEFAULT 'application/pdf',
  report_size_bytes BIGINT NOT NULL,
  
  -- Validación médica facultativa (Feature 005)
  validated_by_doctor_id UUID REFERENCES doctors(id) ON DELETE RESTRICT,
  validated_at TIMESTAMPTZ,
  validation_signature TEXT,
  rejection_reason VARCHAR(255),
  
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_diag_results_patient ON diagnostic_results(patient_id, status);
CREATE INDEX IF NOT EXISTS ix_diag_results_status ON diagnostic_results(status);

-- 2. Tabla de Assets Adicionales (Imágenes representativas para estudios radiológicos)
CREATE TABLE IF NOT EXISTS diagnostic_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  result_id UUID NOT NULL REFERENCES diagnostic_results(id) ON DELETE CASCADE,
  object_key TEXT NOT NULL UNIQUE,
  sha256 CHAR(64) NOT NULL,
  mime_type VARCHAR(100) NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png')),
  size_bytes BIGINT NOT NULL CHECK (size_bytes <= 5242880), -- 5 MB máx
  sort_order SMALLINT NOT NULL DEFAULT 1,
  label VARCHAR(80), -- ej. 'Placa Frontal AP', 'Placa Lateral'
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_diag_assets_result ON diagnostic_assets(result_id);
```

---

## 6. Endpoints REST de Ingesta

| Método | Ruta | Rol Requerido | Propósito |
| :--- | :--- | :---: | :--- |
| `POST` | `/api/v1/lab/results` | `LABORATORIO` | Subir informe PDF analítico por streaming y crear resultado |
| `PUT` | `/api/v1/lab/results/:id/file` | `LABORATORIO` | Rectificar archivo PDF en estado `PENDIENTE_VALIDACION` |
| `POST` | `/api/v1/imaging/studies` | `IMAGENES` | Crear estudio de imagen y subir informe radiológico en PDF |
| `POST` | `/api/v1/imaging/studies/:id/assets` | `IMAGENES` | Adjuntar hasta 3 imágenes representativas optimizadas (JPEG/PNG) |
| `PUT` | `/api/v1/imaging/studies/:id/assets/:assetId` | `IMAGENES` | Rectificar una imagen en estado `PENDIENTE_VALIDACION` |
| `GET` | `/api/v1/diagnostics/pending` | `LABORATORIO`, `IMAGENES`, `MEDICO` | Listar estudios en borrador pendientes de validación |

---

## 7. Fases de Implementación Propuestas (Roadmap para tasks.md)

- **Fase 1: Contratos Zod y Tipos Compartidos (`packages/contracts`)**
  - Esquemas Zod para metadatos de laboratorio, carga multipart y respuestas de asset.
- **Fase 2: Dominio TS Puro y Pruebas Unitarias (`apps/api`)**
  - Entidad `ResultadoDiagnostico`, Value Object `HashSha256`, política de tamaños y tipos MIME.
  - Pruebas unitarias en Vitest para validación de hash y límites.
- **Fase 3: Adaptador MinIO S3 y Persistencia Drizzle (`apps/api`)**
  - Configuración del cliente MinIO y subida por *stream*.
  - Migración SQL `0008_diagnostics_schema.sql` y repositorios Drizzle.
- **Fase 4: Casos de Uso y Controladores REST (`apps/api`)**
  - Casos de uso de carga y rectificación con auditoría inmutable.
  - Controladores en NestJS Fastify con `@fastify/multipart`.
- **Fase 5: Frontend React 19 y Vistas Asistenciales (`apps/web`)**
  - Formularios de carga de PDFs analíticos e imágenes con Radix UI y dropzone accesible.
- **Fase 6: Verificación Integral de Calidad (Gate 4)**
  - Pruebas de integración, comprobación de integridad SHA-256 y cero violaciones `depcruise`.

---

## 8. Ratificación de la Compuerta 2 (Plan Técnico Aprobado)

- **Director del Proyecto:** Jhony Alberto Sulca Mendoza
- **Fecha de Ratificación:** 15 de noviembre de 2026
- **Dictamen:** APROBADO (PASS)
- **Alcance ratificado:**
  1. **Almacenamiento S3:** 100% de binarios pesados en MinIO S3 (Regla 6); base de datos PostgreSQL 16 preservada solo para metadatos y hashes.
  2. **Integridad:** Cálculo streaming en vuelo de hash SHA-256 para todo archivo cargado.
  3. **Seguridad Clínica:** Estado inicial obligatorio `PENDIENTE_VALIDACION` con bloqueo total de URLs para pacientes y apoderados.
  4. **Límites de Formato:** Cumplimiento de RC05 y RC06 (PDF $\le 10$ MB, imágenes $\le 5$ MB, máximo 3 imágenes por estudio).

Aprobado por Antigravity: 2026-11-15

Ratificado por Jhony Alberto Sulca Mendoza: 2026-11-15

## Delimitación de alcance ratificada — 2026-11-27

Por decisión expresa de Jhony, las Features 004–006 se limitan a resultados generados por los servicios del propio hospital y autorizados por el circuito interno. No se incorporan informes de otras instituciones ni se construye historial médico externo. La propuesta de informes externos queda archivada, sin implementación y sin bloquear la entrega actual. Se mantienen las URLs prefirmadas de MinIO para descargar resultados propios. Véase la aclaración vigente en specs/004-carga-resultados-laboratorio/spec.md.

