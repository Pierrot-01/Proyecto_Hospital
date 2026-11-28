# 📐 03. Metodología SDD (Spec-Driven Development) y Compuertas de Calidad
**Sistema Web para la Gestión de Citas Médicas y Entrega de Resultados**  
*Hospital Regional Docente de Las Mercedes · IS-488 Arquitectura de Software · UNSCH*  
**Director del Proyecto:** Jhony Alberto Sulca Mendoza

---

## 1. ¿Qué es SDD y por qué lo usamos?

**Spec-Driven Development (SDD)** es una metodología de ingeniería de software moderna (apoyada por el framework oficial **GitHub Spec Kit**) donde **la especificación es la única fuente de verdad** (*Single Source of Truth*).

### La superación del "Vibe Coding"
En proyectos aficionados o sin rigor, los desarrolladores escriben prompts vagos en el chat ("hazme una pantalla de login") y el agente de IA inventa código desechable sin arquitectura. En un sistema de salud crítico como el Hospital Las Mercedes, eso provocaría:
* Fugas de datos médicos confidenciales.
* Dobles reservas de citas por falta de control transaccional.
* Interfaces inaccesibles para pacientes con discapacidad.

### El Flujo de Trabajo Riguroso:
```mermaid
flowchart LR
    A["1. Constitución<br/>(10 Reglas Inmutables)"] --> B["2. Especificación<br/>(spec.md: QUÉ y POR QUÉ)"]
    B --> C["3. Clarificación<br/>(clarify: Resolver dudas)"]
    C --> D["4. Plan Técnico<br/>(plan.md: CÓMO)"]
    D --> E["5. Lista de Tareas<br/>(tasks.md: Rutas exactas)"]
    E --> F["6. Implementación<br/>(Código limpio)"]
```

---

## 2. Las 4 Compuertas de Calidad (Quality Gates)

Para que ningún agente ni desarrollador avance sin control, el proyecto tiene 4 compuertas formales de aprobación:

```mermaid
stateDiagram-v2
    [*] --> Compuerta1: Redacción de Requerimientos
    Compuerta1 --> Compuerta2: spec.md aprobado por Jhony
    Compuerta2 --> Compuerta3: plan.md firmado por Arquitecto
    Compuerta3 --> Compuerta4: tasks.md desglosado
    Compuerta4 --> [*]: Pruebas unitarias e integración en verde
```

| Compuerta | Nombre | Artefacto Obligatorio | Criterio de Salida | Estado Feature 001 |
| :---: | :--- | :--- | :--- | :---: |
| **Compuerta 1** | Validación de Requerimientos | `spec.md` + `checklists/requirements.md` | Historias de usuario delimitadas y alineadas con la Constitución. | **`APROBADA`** ✅ |
| **Compuerta 2** | Aprobación Arquitectónica | `plan.md` + `contracts/` + `data-model.md` | Firma explícita del Arquitecto (`Aprobado por Antigravity: YYYY-MM-DD`). | **`APROBADA`** ✅ |
| **Compuerta 3** | Desglose Atómico de Tareas | `tasks.md` | Lista completa de tareas con rutas de archivo exactas y criterios de aceptación. | **`APROBADA`** ✅ |
| **Compuerta 4** | Verificación de Entrega | Pruebas (`vitest`), linter, typecheck y escenarios de `quickstart.md`. | Todas las pruebas en verde y cero violaciones arquitectónicas. | **`EN CURSO`** 🟡 |

---

## 3. Las 10 Reglas de Oro Inmutables del Proyecto

1. **Cero Vibe Coding:** Si una tarea no está en `tasks.md`, no se programa.
2. **Cero Plantillas Genéricas:** Toda interfaz se construye con Tokens CSS propios y Radix UI Headless.
3. **El Dominio del Backend es Sagrado:** TypeScript puro en `domain/`, sin decoradores de NestJS ni Drizzle.
4. **Integridad Transaccional Matemática:** Constraint SQL + Transacción ACID + candado temporal en Redis 7.
5. **Accesibilidad Universal Estricta:** Cumplimiento total de WCAG 2.2 AA (100% operable por teclado).
6. **Binarios Médicos Fuera de la BD:** Placas y PDFs a MinIO S3 con URLs temporales de 15 minutos.
7. **End-to-End Type Safety:** Esquemas Zod compartidos entre cliente y servidor. Cero `any`.
8. **Cero Fugas de Memoria en Frontend:** Llamadas asíncronas vía TanStack Query v5 con AbortSignal.
9. **Seguridad y Privacidad Clínica (Ley N° 29733):** Tokens JWT en cookies HttpOnly y datos anonimizados para IA.
10. **Resiliencia ante Fallos Externos:** Transactional Outbox Pattern para notificaciones por correo/SMS.
