# Implementation Plan: Asistente Clínico Inteligente y Búsqueda Semántica (RAG)

**Feature Branch**: `007-asistente-rag` | **Fecha**: 2026-11-15 | **Especificación aprobada**: [spec.md](spec.md)  
**Input**: Feature specification from `/specs/007-asistente-rag/spec.md`  
**Director del Proyecto**: Jhony Alberto Sulca Mendoza  
**Sistema**: Sistema Web para la Gestión de Citas Médicas y Entrega de Resultados (Hospital Las Mercedes)

---

## 1. Summary

Implementar el módulo de **Asistente Clínico Inteligente y Búsqueda Semántica con RAG (Retrieval-Augmented Generation)** del Hospital Regional Docente de Las Mercedes (Chiclayo):
1. **Base de Conocimiento Institucional Aprobada:**
   - Guías oficiales de preparación para exámenes de laboratorio y radiología (horas de ayuno, vestimenta sin metales, recolección de muestras).
   - Cartera oficial de 24 especialidades asistenciales (médicas, quirúrgicas y de apoyo) con sus síntomas de consulta ambulatoria frecuente y consultorios.
   - Preguntas frecuentes de atención, trámites de admisión y requisitos documentarios.
2. **Persistencia Vectorial Integrada con `pgvector` en PostgreSQL 16:**
   - Almacenamiento directo de embeddings vectoriales en la tabla `document_embeddings` usando el tipo nativo `vector(1536)` (o `vector(768)`).
   - Indexación mediante `HNSW` (*Hierarchical Navigable Small World*) con métrica de distancia coseno (`vector_cosine_ops`) para recuperación semántica ultrarrápida (<50 ms).
3. **Guardrails Éticos y Clínicos Estrictos (Regla Constitucional RC04 y RF15):**
   - **Cero Diagnóstico y Cero Prescripción:** Detección y bloqueo algorítmico de solicitudes de automedicación o emisión de diagnósticos definitivos.
   - **Triage de Emergencias Vitales:** Detección de patrones sintomáticos críticos (dolor torácico opresivo, dificultad respiratoria severa, pérdida de conciencia) con emisión inmediata de alerta visual roja para acudir a Emergencias 24h.
   - **Descargo Normativo Obligatorio:** Toda respuesta generada incluye de forma indeleble el disclaimer de no sustitución del acto médico presencial.
4. **Sugerencia de Especialidad y Enlace Accionable a Reserva de Citas:**
   - Identificación de la especialidad idónea para los síntomas descritos y retorno de botones interactivos directos (`/citas/reservar?especialidadId=...`) para agilizar el flujo del paciente sin fricciones.
5. **Consulta Conversacional Segura de Citas Propias:**
   - Acceso autenticado para consultar próximas citas del paciente o sus dependientes vinculados con aislamiento multitenant estricto (`WHERE patient_id = :id`).

---

## 2. Technical Context

**Language/Version**: TypeScript 5.x en modo `strict`; Node.js 22 LTS.  
**Arquitectura**: Clean Architecture en Monolito Modular NestJS Fastify (`apps/api/src/modules/assistant/`).

**Dependencias Principales**:
- **Backend (`apps/api`)**: NestJS (Fastify adapter), `pgvector` con `drizzle-orm`, `zod`.
- **Frontend (`apps/web`)**: React 19, Vite, Radix UI Primitives (Accessible Dialog / Sheet / ScrollArea), Lucide React, TanStack Query v5, Tailwind CSS con tokens institucionales de Las Mercedes.
- **Contratos Compartidos (`packages/contracts`)**: Esquemas Zod para peticiones conversacionales, respuestas con metadatos de citación y botones de acción.
- **Almacenes**:
  - **PostgreSQL 16**: Tablas `knowledge_documents` y `document_embeddings` con extensión nativa `vector`. Búsqueda por similitud coseno (`<=>`).
  - **Audit Log**: Registro inmutable de interacciones y bloqueos de seguridad en `audit_events`.

---

## 3. Constitution & Golden Rules Check

| Regla / Principio | Cómo lo cumple este plan | Estado |
| :--- | :--- | :---: |
| **I. Integridad clínica y ética (RC04 / RF15)** | El asistente rechaza categóricamente prescribir medicamentos o emitir diagnósticos patológicos formales. Incluye descargo obligatorio. | **PASS** |
| **II. Dominio TS puro (Regla 3)** | Guardrails de validación semántica, detección de emergencias, clasificadores de intención y filtros en TypeScript puro. | **PASS** |
| **III. Contract-First y Type Safety (Regla 7)** | Contratos Zod compartidos en `packages/contracts/src/assistant/assistant.schemas.ts`. Prohibido `any`. | **PASS** |
| **IV. Cero Blobs en PostgreSQL (Regla 6)** | Cero archivos binarios en BD. Solo texto normalizado en chunks y vectores matemáticos en `document_embeddings`. | **PASS** |
| **V. Privacidad y Aislamiento Multitenant** | Los embeddings solo contienen documentos institucionales públicos. Las consultas personales de citas filtran por `patient_id` autenticado. | **PASS** |
| **VI. Latencia y Rendimiento (p95 < 2000 ms)** | Índice HNSW en PostgreSQL recupera chunks en <50 ms. Generación sintetizada con límite de tokens. | **PASS** |
| **VII. Triage de Emergencias Médicas** | Reglas de detección inmediata de signos de alarma vital con redirección prioritaria a Emergencias 24h. | **PASS** |
| **VIII. Accesibilidad Universal (WCAG 2.2 AA)** | Interfaz de chat accesible con soporte para lectores de pantalla (`aria-live="polite"`), navegación por teclado y contraste AAA. | **PASS** |
| **Compuerta 1. Clarify** | Aprobado por el Director de Proyecto (Jhony Alberto Sulca Mendoza). | **PASS** |
| **Compuerta 2. Plan Review** | Ratificado para ejecución y diseño de tareas. | **PASS** |

---

## 4. Software Architecture & Component Design

```mermaid
flowchart TD
    subgraph Client["Frontend: React 19 + Radix UI"]
        UI_ChatWidget["AssistantChatWidget (Flotante / Embebido)"]
        UI_MsgList["MessageList (aria-live='polite', Markdown accesible)"]
        UI_ActionBtn["ActionButtons (Reservar en Especialidad)"]
        UI_EmergencyAlert["EmergencyBanner (Alerta Roja 24h)"]
    end

    subgraph API["Backend: NestJS Fastify (Clean Architecture)"]
        subgraph Presentation["Presentation Layer (Controladores)"]
            Ctrl_Assistant["AssistantController (/assistant/chat, /assistant/citas)"]
            Ctrl_Admin["AssistantAdminController (/assistant/documents)"]
        end

        subgraph Application["Application Layer (Casos de Uso)"]
            UC_Chat["ConsultarAsistenteRagUseCase"]
            UC_PatientAppointments["ConsultarProximasCitasAsistenteUseCase"]
            UC_IndexDoc["IndexarDocumentoInstitucionalUseCase"]
        end

        subgraph Domain["Domain Layer (TypeScript Puro)"]
            Guard_Emergency["EmergencyTriageGuard (Detección de riesgo vital)"]
            Guard_ClinicalEthics["ClinicalEthicsGuard (Bloqueo diagnóstico/fármacos)"]
            Pol_Similarity["SimilarityThresholdPolicy (Umbral mínimo >= 0.65)"]
            Builder_Prompt["PromptContextBuilder (Construcción de contexto RAG)"]
        end

        subgraph Infrastructure["Infrastructure Layer (Adaptadores)"]
            Repo_Vector["PgVectorRepository (PostgreSQL 16 HNSW)"]
            Adapter_Embedding["EmbeddingGatewayAdapter (Generación de vectores)"]
            Adapter_LLM["LlmGatewayAdapter (Síntesis de respuestas)"]
            Repo_Appointments["AppointmentsReadOnlyRepository"]
        end
    end

    subgraph Storage["PostgreSQL 16 Database"]
        DB_Vector[("document_embeddings (vector 1536 + HNSW)")]
        DB_Docs[("knowledge_documents (Guías oficiales)")]
        DB_Appointments[("appointments (Filtro por patient_id)")]
    end

    UI_ChatWidget -->|POST /assistant/chat| Ctrl_Assistant
    Ctrl_Assistant --> UC_Chat
    UC_Chat --> Guard_Emergency
    UC_Chat --> Guard_ClinicalEthics
    UC_Chat --> Adapter_Embedding
    UC_Chat --> Repo_Vector
    Repo_Vector --> DB_Vector
    UC_Chat --> Pol_Similarity
    UC_Chat --> Builder_Prompt
    UC_Chat --> Adapter_LLM
    UI_ActionBtn -.->|Navega a Citas| UI_ChatWidget
```

---

## 5. Esquema de Base de Datos (PostgreSQL 16 con `pgvector`)

La migración complementaria `0008_assistant_rag_schema.sql` crea la infraestructura de conocimiento institucional:

```sql
-- Migración: 0008_assistant_rag_schema.sql
-- Base de conocimiento institucional y embeddings vectoriales

CREATE TABLE IF NOT EXISTS knowledge_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category VARCHAR(50) NOT NULL, -- 'PREPARACION_LAB', 'PREPARACION_IMAGENES', 'ESPECIALIDADES', 'FAQ'
    title VARCHAR(255) NOT NULL,
    version VARCHAR(20) NOT NULL DEFAULT '1.0',
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVO',
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE IF NOT EXISTS document_embeddings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id UUID NOT NULL REFERENCES knowledge_documents(id) ON DELETE CASCADE,
    chunk_index INTEGER NOT NULL,
    content TEXT NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    embedding vector(1536) NOT NULL, -- Dimensión estándar de embeddings semánticos
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

-- Índice HNSW con distancia coseno para recuperación sub-50ms
CREATE INDEX IF NOT EXISTS idx_document_embeddings_hnsw 
ON document_embeddings USING hnsw (embedding vector_cosine_ops)
WITH (m = 16, ef_construction = 64);

CREATE INDEX IF NOT EXISTS idx_document_embeddings_document_id 
ON document_embeddings(document_id);
```

---

## 6. Pipeline de Guardrails Éticos y Clínicos (Dominio TS Puro)

### 6.1 Detección de Emergencia Vital (`EmergencyTriageGuard`)
- Evalúa patrones sintomáticos de riesgo vital: *"dolor de pecho opresivo"*, *"falta de aire súbita"*, *"desmayo"*, *"convulsión"*, *"hemorragia abundante"*.
- Si se detecta un patrón crítico, el caso de uso detiene el pipeline RAG y retorna inmediatamente un payload estructurado con `isEmergency: true`, mensaje priorizado y botón de llamada o geolocalización de la Unidad de Emergencias 24h de Las Mercedes.

### 6.2 Bloqueo de Diagnósticos y Prescripciones (`ClinicalEthicsGuard`)
- Evalúa solicitudes que intentan forzar un diagnóstico definitivo (*"Dime qué enfermedad tengo"*) o prescripción de medicamentos (*"Qué pastilla tomo"*, *"Recétame un antibiótico"*).
- El guardia sanitiza la respuesta y emite la negativa protocolar institucional, orientando a reservar una cita presencial con el especialista médico correspondiente.

### 6.3 Umbral de Similitud Coseno (`SimilarityThresholdPolicy`)
- Recupera los fragmentos de conocimiento con el operador `<=>` (cosine distance).
- **Fórmula de similitud**: $\text{similitud} = 1 - \text{distancia\_coseno}$.
- Si la similitud del fragmento superior es $< 0.65$, el asistente declara honestamente no disponer de información oficial específica y sugiere consultar en Ventanilla de Admisión, evitando alucinaciones.

---

## 7. Contratos de Datos (Zod Contracts)

En `packages/contracts/src/assistant/assistant.schemas.ts`:

```typescript
import { z } from 'zod';

export const ChatMessageRequestSchema = z.object({
  message: z.string().min(2).max(1000).trim(),
  conversationId: z.string().uuid().optional(),
});

export const ChatSuggestedActionSchema = z.object({
  type: z.enum(['BOOK_APPOINTMENT', 'VIEW_RESULTS', 'EMERGENCY_CONTACT', 'FAQ_LINK']),
  label: z.string(),
  url: z.string(),
  specialtyId: z.string().uuid().optional(),
  specialtyName: z.string().optional(),
});

export const ChatMessageResponseSchema = z.object({
  reply: z.string(),
  conversationId: z.string().uuid(),
  isEmergency: z.boolean(),
  disclaimer: z.string(),
  suggestedActions: z.array(ChatSuggestedActionSchema).default([]),
  sources: z.array(z.object({
    title: z.string(),
    category: z.string(),
  })).default([]),
});
```

---

## 8. Verificación y Casos de Prueba Automatizados

1. **Prueba Unitaria de Triage de Emergencias (`emergency-triage.spec.ts`):**
   - Evaluar consultas de infarto o paro respiratorio $\rightarrow$ Verificar que se activa `isEmergency: true` y la recomendación de Emergencias 24h sin pasar al LLM.
2. **Prueba Unitaria de Guardrail Ético (`clinical-ethics.spec.ts`):**
   - Evaluar consultas pidiendo recetas de antibióticos $\rightarrow$ Verificar que se bloquea la prescripción y se adjunta el descargo normativo obligatorio.
3. **Prueba de Recuperación Vectorial (`similarity-threshold.spec.ts`):**
   - Consultas con score $< 0.65 \rightarrow$ Retorna respuesta transparente de fallback institucional sin alucinar datos médicos.
4. **Prueba de Privacidad Multitenant de Citas (`patient-citas-rag.spec.ts`):**
   - Consultas de citas propias autenticadas $\rightarrow$ Filtro estricto por `patient_id` verificado en token de sesión; usuarios anónimos reciben rechazo `401 Unauthorized`.

Aprobado por Antigravity: 2026-11-15

Ratificado por Jhony Alberto Sulca Mendoza: 2026-11-15


## Rectificación técnica de auditoría — 2026-11-20

Proveedor de embeddings semántico pendiente de selección y configuración; se retira el uso automático del adaptador de hashing léxico. Fuente provisional solicitada: Hospital Regional de Ayacucho. Migración 0012 exige revisión y URL antes de recuperar un documento; no hay corpus clínico aprobado cargado.
