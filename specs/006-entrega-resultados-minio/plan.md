# Implementation Plan: Entrega Segura de Resultados y Visor de Diagnóstico en MinIO

**Feature Branch**: `006-entrega-resultados-minio` | **Fecha**: 2026-11-15 | **Especificación aprobada**: [spec.md](spec.md)  
**Input**: Feature specification from `/specs/006-entrega-resultados-minio/spec.md`  
**Director del Proyecto**: Jhony Alberto Sulca Mendoza  
**Sistema**: Sistema Web para la Gestión de Citas Médicas y Entrega de Resultados (Hospital Las Mercedes)

---

## 1. Summary

Implementar el módulo de cara al paciente de **Entrega Segura de Resultados Diagnósticos** del Hospital Regional Docente de Las Mercedes:
1. **Portal Asistencial de Resultados:** Bandeja accesible para que pacientes y padres de familia consulten los análisis clínicos y estudios de imágenes validados de ellos y sus dependientes vinculados.
2. **Generación de URLs Pre-firmadas S3 (TTL = 15 minutos):**  
   Emisión controlada de enlaces temporales de descarga directa contra MinIO S3 (`presignedGetObject`) con caducidad estricta de 900 segundos. El backend NestJS actúa como autenticador y autorizador, permitiendo que la descarga masiva ocurra directamente desde MinIO sin consumir ancho de banda ni bloquear los hilos del servidor de aplicaciones.
3. **Visor de Imágenes Médicas en HTML5 Canvas (60 FPS):**  
   Componente web ligero y accesible para explorar radiografías, ecografías y tomografías con aceleración por hardware (zoom digital, rotación, brillo e inversión de contraste) sin descargar archivos pesados.
4. **Verificación Estricta de Titularidad y Revocación Inmediata:**  
   `ObjectOwnerGuard` valida en cada solicitud que el usuario sea el titular o un apoderado con vínculo `ACTIVO` y alcance `RESULTADOS`. Si el vínculo fue revocado, la emisión de enlaces se bloquea en el acto.
5. **Auditoría Forense de Acceso a Salud (Ley N° 29733):**  
   Toda emisión de enlace de descarga genera una pista inmutable append-only en `audit_events` con el usuario solicitante, paciente titular, resultado, IP y timestamp UTC.

---

## 2. Technical Context

**Language/Version**: TypeScript 5.x en modo `strict`; Node.js 22 LTS.  
**Arquitectura**: Clean Architecture en Monolito Modular NestJS Fastify (`apps/api/src/modules/diagnostics/`).

**Dependencias Principales**:
- **Backend (`apps/api`)**: NestJS (Fastify adapter), `minio` (S3 SDK oficial con `presignedGetObject`), `drizzle-orm`, `drizzle-kit`, `zod`.
- **Frontend (`apps/web`)**: React 19, Vite, HTML5 Canvas API, Radix UI Primitives (Tabs, Dialog, Toolbar accesible), Motion, TanStack Query v5, CSS Tokens institucionales.
- **Contratos Compartidos (`packages/contracts`)**: Esquemas Zod para consulta de resultados de pacientes, carga útil de enlace temporal y visor de placas.
- **Almacenes**:
  - **MinIO S3**: Almacén físico de objetos binarios (bucket `hospital-diagnostics`) con URLs prefirmadas.
  - **PostgreSQL 16**: Consulta de `diagnostic_results`, `diagnostic_assets`, `representations` y registro inmutable en `audit_events`.

---

## 3. Constitution & Golden Rules Check

| Regla / Principio | Cómo lo cumple este plan | Estado |
| :--- | :--- | :---: |
| **I. Integridad clínica y privacidad** | Solo el paciente titular o apoderado activo accede a los resultados. Cero enlaces públicos permanentes. | **PASS** |
| **II. Dominio TS puro (Regla 3)** | Lógica de autorización de descarga y políticas de vigencia temporal en TypeScript puro sin librerías externas. | **PASS** |
| **III. Contract-First y Type Safety (Regla 7)** | Contratos Zod compartidos en `packages/contracts/src/diagnostics/delivery.schemas.ts`. Prohibido `any`. | **PASS** |
| **IV. Diseño de Autor y Accesibilidad (Regla 2 y 5)** | Visor Canvas con controles de teclado (`role="toolbar"`, atajos accesibles) y diseño con tokens CSS propios de Las Mercedes. | **PASS** |
| **V. Liberación de Ancho de Banda (Regla 6 y 8)** | El backend genera la URL prefirmada en <50 ms; la descarga del binario pesado ocurre directamente desde MinIO S3 al navegador. | **PASS** |
| **VI. Enlaces Temporales Seguros (TTL 15 min)** | Caducidad forzada a 900 segundos; MinIO rechaza cualquier intento de reutilización posterior. | **PASS** |
| **VII. Revocación Inmediata de Apoderados** | La API verifica el estado del vínculo en PostgreSQL en cada solicitud antes de firmar cualquier URL temporal. | **PASS** |
| **VIII. Auditoría Inmutable (Regla 9 / Ley N° 29733)** | Cada descarga registra evento `CLINICAL_DATA_DOWNLOAD` con usuario, paciente, resultado, IP y timestamp UTC. | **PASS** |
| **Compuerta 1. Clarify** | Resuelto: Retorno JSON con URL firmada de 15 min + descarga independiente de informe PDF e imágenes representativas. | **PASS** |
| **Compuerta 2. Plan Review** | Propuesta técnica en revisión formal del Director de Proyecto (Jhony Alberto Sulca Mendoza). | **EN REVISIÓN** |

---

## 4. Software Architecture & Component Design

```mermaid
flowchart TD
    subgraph Client["Frontend: React 19 + Radix UI + HTML5 Canvas"]
        UI_ResultsPage["PatientResultsPage (Pestañas Laboratorio e Imágenes)"]
        UI_DependentSwitch["DependentSwitcher (Selector de Hijos / Dependientes)"]
        UI_CanvasViewer["DiagnosticCanvasViewer (Zoom 3x, Contraste, 60 FPS)"]
        UI_DownloadBtn["DownloadAction (Gestión de URL temporal y barra de progreso)"]
    end

    subgraph API["Backend: NestJS Fastify (Clean Architecture)"]
        subgraph Presentation["Presentation Layer (Controladores)"]
            Ctrl_Delivery["PatientResultsController (/diagnostics/results)"]
        end

        subgraph Application["Application Layer (Casos de Uso)"]
            UC_ListResults["ListarResultadosPacienteUseCase"]
            UC_GetDownload["GenerarEnlaceDescargaResultadoUseCase"]
            UC_GetAssetDownload["GenerarEnlaceDescargaAssetUseCase"]
        end

        subgraph Domain["Domain Layer (TypeScript Puro)"]
            Pol_Auth["PoliticaAccesoResultado (Domain Policy)"]
            VO_TTL["TiempoExpiracionEnlace (Value Object = 900s)"]
        end

        subgraph Infrastructure["Infrastructure Layer"]
            Adapter_MinIO["MinioStorageAdapter (presignedGetObject)"]
            Repo_Diag["ResultadoDrizzleRepository (PostgreSQL 16)"]
            Repo_Rep["RepresentacionDrizzleRepository (PostgreSQL 16)"]
            Audit_Adp["AuditService (Append-Only SHA-256)"]
        end
    end

    UI_ResultsPage --> Ctrl_Delivery
    UI_DependentSwitch --> Ctrl_Delivery
    UI_CanvasViewer --> Ctrl_Delivery
    UI_DownloadBtn --> Ctrl_Delivery

    Ctrl_Delivery --> UC_ListResults
    Ctrl_Delivery --> UC_GetDownload
    Ctrl_Delivery --> UC_GetAssetDownload

    UC_ListResults --> Pol_Auth
    UC_ListResults --> Repo_Rep
    UC_ListResults --> Repo_Diag

    UC_GetDownload --> Pol_Auth
    UC_GetDownload --> Repo_Rep
    UC_GetDownload --> Repo_Diag
    UC_GetDownload --> Adapter_MinIO
    UC_GetDownload --> Audit_Adp

    UC_GetAssetDownload --> Pol_Auth
    UC_GetAssetDownload --> Repo_Diag
    UC_GetAssetDownload --> Adapter_MinIO
    UC_GetAssetDownload --> Audit_Adp
```

---

## 5. Endpoints REST de Entrega de Resultados

| Método | Ruta | Rol Requerido | Propósito |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/v1/diagnostics/results/my` | `PACIENTE`, `REPRESENTANTE` | Listar resultados validados del paciente autenticado o dependiente |
| `GET` | `/api/v1/diagnostics/results/:id` | `PACIENTE`, `REPRESENTANTE` | Obtener detalle estructurado de un estudio diagnóstico |
| `GET` | `/api/v1/diagnostics/results/:id/download` | `PACIENTE`, `REPRESENTANTE` | Generar URL pre-firmada temporal de 15 min para descargar informe PDF |
| `GET` | `/api/v1/diagnostics/results/:id/assets/:assetId/download` | `PACIENTE`, `REPRESENTANTE` | Generar URL pre-firmada para descargar o visualizar placa radiológica |

---

## 6. Fases de Implementación Propuestas (Roadmap para tasks.md)

- **Fase 1: Contratos Zod y Tipos Compartidos (`packages/contracts`)**
  - Contratos Zod para consulta de resultados de pacientes, respuestas de URLs temporales y visor.
- **Fase 2: Dominio TS Puro y Políticas de Acceso (`apps/api`)**
  - Política de autorización de resultados y pruebas unitarias en Vitest.
- **Fase 3: Casos de Uso y Adaptador S3 (`apps/api`)**
  - Servicio `presignedGetObject` en MinIO con TTL de 900 segundos y registro de auditoría.
- **Fase 4: Controladores REST y Guards (`apps/api`)**
  - `PatientResultsController` con validación de titularidad y representación familiar.
- **Fase 5: Frontend React 19 y Visor Canvas (`apps/web`)**
  - Bandeja de resultados con selector de dependientes y visor HTML5 Canvas a 60 FPS.
- **Fase 6: Verificación Integral de Calidad (Gate 4)**
  - Pruebas de integración, verificación de expiración de enlaces y cero violaciones `depcruise`.

---

## 7. Ratificación de la Compuerta 2 (Plan Técnico Aprobado)

- **Director del Proyecto:** Jhony Alberto Sulca Mendoza
- **Fecha de Ratificación:** 15 de noviembre de 2026
- **Dictamen:** APROBADO (PASS)
- **Alcance ratificado:**
  1. **Seguridad:** URLs prefirmadas de MinIO S3 con expiración obligatoria de 15 minutos (900 s).
  2. **Rendimiento:** Descarga directa desde MinIO liberando hilos del backend NestJS.
  3. **Visor Diagnóstico:** Lienzo HTML5 Canvas accesible a 60 FPS con herramientas de zoom y contraste.
  4. **Representación:** Entrega directa a padres de familia para sus dependientes con revocación en tiempo real.

Aprobado por Antigravity: 2026-11-15

Ratificado por Jhony Alberto Sulca Mendoza: 2026-11-15
