# Implementation Plan: Validación Médica Facultativa y Firma de Informes

**Feature Branch**: `005-validacion-medica` | **Fecha**: 2026-11-15 | **Especificación aprobada**: [spec.md](spec.md)  
**Input**: Feature specification from `/specs/005-validacion-medica/spec.md`  
**Director del Proyecto**: Jhony Alberto Sulca Mendoza  
**Sistema**: Sistema Web para la Gestión de Citas Médicas y Entrega de Resultados (Hospital Las Mercedes)

---

## 1. Summary

Implementar el módulo clínico de **Validación Médica Facultativa y Firma de Informes** del Hospital Regional Docente de Las Mercedes:
1. **Bandeja Médica Especializada:**  
   Vistas adaptadas para médicos patólogos (revisión de analítica sanguínea y rangos biológicos) y médicos radiólogos (pantalla dividida: visor de imágenes representativas + lectura del informe descriptivo).
2. **Firma Digital Criptográfica Asistencial (Server-Side Digital Signature):**  
   Firma criptográfica generada mediante HMAC-SHA256 sellando la identidad del médico facultativo (CMP, RNE), el timestamp oficial UTC y el hash SHA-256 del informe PDF almacenado en MinIO S3. Generación de código QR forense (`HHRH|DOC|{resultId}|{cmp}|{sha256}`) para verificación pública inmediata.
3. **Flujo de Rechazo y Observación Técnica:**  
   Capacidad para rechazar estudios con deficiencias de calidad (muestras hemolizadas, placas movidas) exigiendo motivo técnico obligatorio ($\ge 10$ caracteres) y enviándolos a reproceso interno sin alarmar al paciente.
4. **Notificación Transaccional Outbox (Regla 10 de la Constitución):**  
   Al momento de aprobar el resultado, se actualiza el estado a `VALIDADO` y se inserta un evento en `outbox` en la **misma transacción ACID de PostgreSQL** para despachar el correo de aviso al paciente de forma asíncrona.

---

## 2. Technical Context

**Language/Version**: TypeScript 5.x en modo `strict`; Node.js 22 LTS.  
**Arquitectura**: Clean Architecture en Monolito Modular NestJS Fastify (`apps/api/src/modules/diagnostics/`).

**Dependencias Principales**:
- **Backend (`apps/api`)**: NestJS (Fastify adapter), `node:crypto` (HMAC y SHA-256 nativos sin librerías externas pesadas), `drizzle-orm`, `drizzle-kit`, `minio` (S3 SDK para previsualización interna), `zod`.
- **Frontend (`apps/web`)**: React 19, Vite, Radix UI Primitives, Split-view accesible para radiología, Canvas/Viewer ligero para imágenes, Motion, TanStack Query v5, CSS Tokens institucionales.
- **Contratos Compartidos (`packages/contracts`)**: Esquemas Zod para la bandeja de pendientes, aprobación con firma y rechazo con motivo técnico.
- **Almacenes**:
  - **PostgreSQL 16**: Actualización de `diagnostic_results` (`validated_by_doctor_id`, `validated_at`, `validation_signature`, `status`), auditoría inmutable en `audit_events` y encolado en `outbox`.
  - **MinIO S3**: Generación de URLs temporales internas de lectura para el médico validador.

---

## 3. Constitution & Golden Rules Check

| Regla / Principio | Cómo lo cumple este plan | Estado |
| :--- | :--- | :---: |
| **I. Integridad clínica y privacidad** | Solo médicos especialistas con CMP/RNE activos pueden validar informes. Cero publicación sin firma facultativa. | **PASS** |
| **II. Dominio TS puro (Regla 3)** | Entidad `FirmaFacultativa`, políticas de validación de CMP/RNE y cálculo de payload QR en TypeScript puro sin librerías de infraestructura. | **PASS** |
| **III. Contract-First y Type Safety (Regla 7)** | Contratos Zod compartidos en `packages/contracts/src/diagnostics/validation.schemas.ts`. Prohibido `any`. | **PASS** |
| **IV. Diseño de Autor y Accesibilidad (Regla 2 y 5)** | Bandeja médica accesible con split-view por teclado, foco atrapado en diálogo de confirmación de firma y contraste WCAG 2.2 AA. | **PASS** |
| **V. Inmutabilidad Post-Validación** | Una vez validado, el estudio pasa a solo lectura permanente en base de datos. Ningún usuario puede alterar el PDF ni sus metadatos. | **PASS** |
| **VI. Binarios fuera de la BD (Regla 6)** | Los informes y placas permanecen en MinIO S3; PostgreSQL solo registra el string de firma HMAC y el ID del facultativo. | **PASS** |
| **VII. Sin dependencias externas frágiles (RC07)** | Firma digital asistencial server-side con criptografía asimétrica/HMAC institucional, evitando la necesidad de hardware USB físico en el navegador. | **PASS** |
| **VIII. Auditoría Inmutable (Regla 9 / Ley N° 29733)** | Cada aprobación o rechazo registra usuario médico, CMP, RNE, hash SHA-256 del PDF, fecha UTC e IP de origen. | **PASS** |
| **IX. Resiliencia Outbox (Regla 10)** | La notificación de resultado publicado se persiste en la tabla `outbox` dentro de la transacción de validación. | **PASS** |
| **Compuerta 1. Clarify** | Resuelto: Sello digital facultativo con CMP/RNE y código QR forense + aviso automático al paciente vía Outbox. | **PASS** |
| **Compuerta 2. Plan Review** | Propuesta técnica en revisión formal del Director de Proyecto (Jhony Alberto Sulca Mendoza). | **EN REVISIÓN** |

---

## 4. Software Architecture & Component Design

```mermaid
flowchart TD
    subgraph Client["Frontend: React 19 + Radix UI + CSS Tokens"]
        UI_ReviewInbox["MedicalReviewInboxPage (Bandeja según Especialidad)"]
        UI_SplitView["RadiologySplitView (Placas a la izquierda + Informe a la derecha)"]
        UI_SignModal["SignValidationDialog (Doble confirmación de firma)"]
        UI_RejectModal["RejectObservationDialog (Motivo técnico obligatorio)"]
    end

    subgraph API["Backend: NestJS Fastify (Clean Architecture)"]
        subgraph Presentation["Presentation Layer (Controladores)"]
            Ctrl_Validation["ValidationController (/diagnostics/validation)"]
        end

        subgraph Application["Application Layer (Casos de Uso)"]
            UC_ListPending["ListarEstudiosPendientesUseCase"]
            UC_Validate["ValidarInformeMedicoUseCase"]
            UC_Reject["RechazarEstudioDiagnosticoUseCase"]
        end

        subgraph Domain["Domain Layer (TypeScript Puro)"]
            Ent_Firma["FirmaFacultativa (Entity / Value Object)"]
            Pol_Inmutabilidad["PoliticaInmutabilidadResultado (Domain Policy)"]
            VO_QR["PayloadVerificacionForense (Value Object)"]
        end

        subgraph Infrastructure["Infrastructure Layer"]
            Adapter_Crypto["CryptoSignatureService (HMAC-SHA256 institucional)"]
            Repo_Diag["ResultadoDrizzleRepository (PostgreSQL 16)"]
            Repo_Doc["DoctorDrizzleRepository (Verificación CMP/RNE)"]
            Outbox_Adp["OutboxRepository (Transaccional)"]
            Audit_Adp["AuditService (Append-Only SHA-256)"]
        end
    end

    UI_ReviewInbox --> Ctrl_Validation
    UI_SplitView --> Ctrl_Validation
    UI_SignModal --> Ctrl_Validation
    UI_RejectModal --> Ctrl_Validation

    Ctrl_Validation --> UC_ListPending
    Ctrl_Validation --> UC_Validate
    Ctrl_Validation --> UC_Reject

    UC_Validate --> Pol_Inmutabilidad
    UC_Validate --> Repo_Doc
    UC_Validate --> Adapter_Crypto
    UC_Validate --> Repo_Diag
    UC_Validate --> Outbox_Adp
    UC_Validate --> Audit_Adp

    UC_Reject --> Repo_Diag
    UC_Reject --> Audit_Adp
```

---

## 5. Lógica de Negocio y Criptografía

### A. Algoritmo de Firma Facultativa Institucional
Cuando el médico aprueba el estudio:
1. El backend verifica que el usuario autenticado cuente con un registro activo en la tabla `doctors`, extrayendo su `cmpNumber` y `rneNumber`.
2. Se recupera el `report_sha256` del archivo en MinIO.
3. Se calcula la firma digital institucional:
   $$\text{Firma} = \text{HMAC-SHA256}\Big(\text{ClaveInstitucional}, \text{ResultId} \mathbin{\Vert} \text{CMP} \mathbin{\Vert} \text{RNE} \mathbin{\Vert} \text{SHA256}_{\text{PDF}} \mathbin{\Vert} \text{Timestamp}_{\text{UTC}}\Big)$$
4. Se estructura la carga útil para el código QR impreso:
   $$\text{QR Payload} = \texttt{"HHRH|DOC|"}\mathbin{\Vert}\text{ResultId}\mathbin{\Vert}\text{CMP}\mathbin{\Vert}\text{SHA256}$$
5. En una sola transacción ACID de PostgreSQL:
   - Se actualiza `status = 'VALIDADO'`, `validated_by_doctor_id`, `validated_at` y `validation_signature`.
   - Se inserta el evento `DIAGNOSTIC_RESULT_PUBLISHED` en `outbox` con el correo del paciente y enlace al portal.
   - Se registra el evento en `audit_events`.

---

## 6. Endpoints REST de Validación Médica

| Método | Ruta | Rol Requerido | Propósito |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/v1/diagnostics/validation/pending` | `VALIDADOR`, `MEDICO` | Listar estudios pendientes de validación para el médico |
| `GET` | `/api/v1/diagnostics/validation/:id/preview` | `VALIDADOR`, `MEDICO` | Obtener URL temporal de MinIO para lectura interna del informe y placas |
| `POST` | `/api/v1/diagnostics/validation/:id/approve` | `VALIDADOR`, `MEDICO` | Aprobar y estampar firma digital facultativa institucional |
| `POST` | `/api/v1/diagnostics/validation/:id/reject` | `VALIDADOR`, `MEDICO` | Rechazar estudio consignando motivo técnico obligatorio ($\ge 10$ caracteres) |

---

## 7. Fases de Implementación Propuestas (Roadmap para tasks.md)

- **Fase 1: Contratos Zod y Tipos Compartidos (`packages/contracts`)**
  - Contratos Zod para aprobación con firma, rechazo y respuestas de bandeja médica.
- **Fase 2: Dominio TS Puro y Criptografía (`apps/api`)**
  - Value Objects `FirmaFacultativa`, `PayloadVerificacionForense` y pruebas de hashing.
  - Política de inmutabilidad clínica y pruebas unitarias en Vitest.
- **Fase 3: Casos de Uso y Persistencia Drizzle (`apps/api`)**
  - `ValidarInformeMedicoUseCase` con transacción ACID y Outbox.
  - `RechazarEstudioDiagnosticoUseCase` con motivo obligatorio.
- **Fase 4: Controladores REST y Guards de Especialidad (`apps/api`)**
  - `ValidationController` protegido con `RolesGuard(['VALIDADOR', 'MEDICO'])`.
- **Fase 5: Frontend React 19 y Bandeja Facultativa (`apps/web`)**
  - Bandeja de revisión, split-view para radiología y diálogo modal de firma con confirmación doble.
- **Fase 6: Verificación Integral de Calidad (Gate 4)**
  - Pruebas de integración, verificación de firma criptográfica y cero violaciones `depcruise`.

Aprobado por Antigravity: 2026-11-15

Ratificado por Jhony Alberto Sulca Mendoza: 2026-11-15
