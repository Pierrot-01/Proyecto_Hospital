# 04. Módulo RAG con IA: Asistencia Clínica y Orientación al Paciente

## 1. Visión y Propósito del Módulo RAG

El módulo de **Retrieval-Augmented Generation (RAG)** dota a la plataforma del Hospital Las Mercedes de capacidades de búsqueda semántica e inteligencia artificial generativa, **sin exponer datos privados a terceros y sin riesgo de alucinaciones médicas**.

Aprovecha la base de datos existente **PostgreSQL 16 con la extensión `pgvector`**, eliminando la necesidad de adquirir servicios vectoriales externos como Pinecone o ChromaDB.

---

## 2. Flujo de Indexación y Consulta RAG

```mermaid
flowchart TD
    subgraph Indexacion["Fase 1: Ingesta y Vectorización (Asíncrona)"]
        DOC["PDF de Resultado en MinIO o<br/>Guía de Especialidades"] --> EXT["Extracción y Limpieza de Texto"]
        EXT --> ANON["Anonimización de Datos Personales (Ley 29733)"]
        ANON --> EMB["Modelo de Embeddings (1536 dimensiones)"]
        EMB --> PGV["Tabla documentos_embeddings en PostgreSQL con pgvector"]
    end

    subgraph Consulta["Fase 2: Consulta del Usuario (En Vivo)"]
        PAC["Paciente o Médico"] -->|"Pregunta en lenguaje natural"| CTRL["Controlador Asistente IA"]
        CTRL -->|"Genera vector de la pregunta"| EMB2["Modelo de Embeddings"]
        EMB2 -->|"Búsqueda de similitud de coseno"| PGV
        PGV -->|"3 fragmentos más cercanos con filtro paciente_id"| CTX["Contexto Relevante"]
        CTX -->|"Prompt con contexto + pregunta"| LLM["LLM (Llama 3 / Gemini)"]
        LLM -->|"Streaming de respuesta (SSE)"| PAC
    end
```

---

## 3. Seguridad y Privacidad Multitenant (Regla Innegociable)

Para garantizar el cumplimiento de la **Ley de Protección de Datos Personales (Ley N° 29733)** y la ética médica:

1. **Filtro Estricto por Paciente:**  
   La consulta vectorial a PostgreSQL siempre incluye una cláusula `WHERE` que filtra por el `paciente_id` extraído del token JWT verificado:
   ```sql
   SELECT fragmento_texto 
   FROM documentos_embeddings 
   WHERE paciente_id = $1 
   ORDER BY embedding <=> $2 
   LIMIT 3;
   ```
   Es físicamente imposible que un paciente acceda a información clínica de otro usuario.

2. **Anonimización Previa:**  
   Antes de generar el vector, se eliminan el DNI, nombres completos y números de historia clínica mediante expresiones regulares y validadores de privacidad.

3. **Descargo de Responsabilidad (Disclaimer):**  
   Toda respuesta generada por el módulo incluye la advertencia formal:  
   *"Este asistente brinda orientación e información basada en sus documentos. No sustituye la consulta médica presencial ni constituye un diagnóstico vinculante."*

