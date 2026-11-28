# README histórico

Archivado el 2026-11-27. Los estados y métricas siguientes son históricos; consultar las auditorías vigentes.

# 🏥 Sistema de Gestión Hospitalaria (HRA)
### Sistema Web para la Gestión de Citas Médicas y Entrega de Resultados
**Hospital Regional Docente de Las Mercedes (Chiclayo)**  
**Curso:** Arquitectura de Software (IS-488) · **UNSCH**  
**Director del Proyecto:** Jhony Alberto Sulca Mendoza  
**Agentes Colaboradores:** Antigravity (Arquitecto · Google DeepMind) & OpenCode (Implementador · DeepSeek)

---

> [!IMPORTANT]
> ## 🧭 GUÍA DE CONTEXTO Y ESTADO PARA EL AGENTE (LEER AL REANUDAR SESIÓN)
> Si acabas de iniciar o retomar una sesión con Jhony, **este documento es tu punto de partida obligatorio**.  
> Contiene el estado exacto del proyecto, las decisiones de negocio inmutables ya acordadas, las restricciones operativas y el plan de acción inmediato para continuar sin perder ni un solo bit de contexto.

---

## 1. 🛡️ Reglas Operativas Inmutables (Innegociables)

1. **PROHIBIDO REALIZAR COMMITS O PUSH EN GIT:**  
   Directiva expresa de Jhony: *"no git dejalo por ahora"*. **Bajo ninguna circunstancia ejecutes `git commit` o `git push`** salvo que Jhony lo ordene de forma explícita en el chat.
2. **METODOLOGÍA SDD Y COMPUERTAS ESTRICTAS:**  
   Cero "vibe coding" y **cero adelantarse a programar sin aprobación**. El ciclo estricto es:
   $$\text{Especificación (spec.md)} \longrightarrow \text{Plan y Auditoría (plan.md)} \longrightarrow \text{Aprobación de Jhony} \longrightarrow \text{Tareas (tasks.md)} \longrightarrow \text{Implementación}$$
3. **REGLA DE UNA FRASE EN `tasks.md`:**  
   Todas las tareas en `tasks.md` deben estar formuladas en **exactamente una sola frase concisa y ejecutable**.
4. **COMPUERTA DE FRONTEND (FIGMA FIRST):**  
   El diseño visual, componentes y flujos de usuario del Frontend en React 19 **deben reflejar 1:1 el diseño de Figma que proporcione Jhony**. Prohibido inventar interfaces o estilos fuera de lo acordado con el Figma y los design tokens institucionales de Las Mercedes.
5. **STACK TECNOLÓGICO OFICIAL:**
   - **Frontend:** React 19 + Vite + TypeScript Strict + CSS Tokens institucionales de Las Mercedes + Primitivas Headless Radix UI (cero Tailwind UI o plantillas prehechas) + Motion + TanStack Query v5.
   - **Backend:** NestJS con Fastify Adapter + Clean Architecture (Dominio en TS puro, sin decoradores) + Drizzle ORM + PostgreSQL 16.
   - **Concurrencia y Cache:** Redis 7 (Candados distribuidos Redlock para cero-doble-reserva).
   - **Almacenamiento Clínico:** MinIO S3 (exclusivo para PDFs de laboratorio e imágenes diagnósticas con URLs pre-firmadas de 15 min).
   - **Contratos:** Zod en `packages/contracts` compartido para End-to-End Type Safety.
6. **CONSULTAR Y EXPLICAR ANTES DE EJECUTAR:**  
   Siempre explica a Jhony con claridad qué vas a hacer, qué archivos tocarás y por qué, antes de solicitar su confirmación.

---

## 2. 📊 Estado Actual del Proyecto (Snapshot)

```mermaid
flowchart LR
    F1["Feature 001: Auth, RBAC, Representación y Auditoría<br/><b>100% COMPLETO (T001-T125)</b>"]
    F2["Feature 002: Reserva y Cancelación de Citas<br/><b>BACKEND Y MOTOR LISTO (64 tests) · FRONTEND EN COMPUERTA FIGMA</b>"]
    F3["Feature 003: Programación Médica y Agendas<br/><b>PRÓXIMO OBJETIVO</b>"]
    F4["Feature 004: Carga de Resultados de Laboratorio"]
    F5["Feature 005: Validación Médica Facultativa"]
    F6["Feature 006: Entrega Segura MinIO + Visor Canvas"]
    F7["Feature 007: Asistente Clínico RAG con IA"]

    F1 ==> F2
    F2 ==>|Tras incorporar auditoría y Figma| F3
    F3 -.-> F4
    F4 -.-> F5
    F5 -.-> F6
    F6 -.-> F7

    style F1 fill:#22c55e,stroke:#15803d,color:#ffffff,stroke-width:2px
    style F2 fill:#3b82f6,stroke:#1d4ed8,color:#ffffff,stroke-width:2px
    style F3 fill:#f1f5f9,stroke:#94a3b8,color:#475569
    style F4 fill:#f1f5f9,stroke:#94a3b8,color:#475569
    style F5 fill:#f1f5f9,stroke:#94a3b8,color:#475569
    style F6 fill:#f1f5f9,stroke:#94a3b8,color:#475569
    style F7 fill:#f1f5f9,stroke:#94a3b8,color:#475569
```

### ✅ Feature 001 (`specs/001-autenticacion-y-rbac`) — CERRADA Y VERIFICADA
- **Fase 1 (Setup inicial):** Monorepo pnpm, TypeScript estricto, ESLint, dependency-cruiser, Docker Compose (`T001`–`T014`).
- **Fase 2 (Foundational):** Dominio basal, 14 tablas Drizzle, 6 migraciones SQL, Outbox pattern, Design tokens CSS (`T015`–`T069`).
- **Fase 3 (US1 - Sesión Segura):** Login, refresh tokens rotativos, bloqueo anti-fuerza bruta, restablecimiento de contraseña (`T070`–`T105`).
- **Checkpoint Docker (`T106`):** Pruebas de integración E2E con contenedores reales pausadas a la espera de que Docker esté activo (no bloqueante para la lógica unitaria).
- **Fase 4 (US2 - Control de Acceso RBAC y Titularidad):** Matriz de 9 roles hospitalarios, política de titularidad de paciente (`T107`–`T115`).
- **Fase 5 (US3 - Representación Legal/Familiar):** Gestión de apoderados (padres/tutores) vinculados a pacientes dependientes (`T116`–`T120`).
- **Fase 6 (US4 - Auditoría Inmutable):** Registro append-only en PostgreSQL con cálculo criptográfico SHA-256 (`T121`–`T124`).
- **Fase 7 (Cierre y Calidad / Gate 4):** Verificación integral (`T125`).

### 🟡 Feature 002 (`specs/002-reserva-citas`) — MOTOR BACKEND LISTO · AUDITORÍA Y FIGMA EN CURSO
- **Motor Backend y Contratos:** Completados con contratos Zod (`availability`, `booking`, `ticket`), dominio puro (`Cita`, `HorarioMedico`, políticas de 24h y no duplicidad), persistencia Drizzle (`specialties`, `doctors`, `doctor_schedules`, `appointments` con constraint `UNIQUE`), adaptador Redlock en Redis 7 y controladores REST.
- **Auditoría de Requisitos Realizada:** Se detectaron 6 puntos clave a incorporar en el plan (ver Sección 4).
- **Frontend en Pausa (Compuerta Figma):** A la espera de los diseños oficiales en Figma de Jhony para replicar la interfaz de forma exacta.

### 🧪 Métricas de Calidad Actuales (100% Verificadas)
- **Pruebas Unitarias (`vitest`):** **64 pasadas**, 0 fallidas, 14 skipped (integración Docker).
- **Compilación TypeScript Backend (`apps/api`):** **0 errores** (`tsc --noEmit`).
- **Compilación TypeScript Frontend (`apps/web`):** **0 errores** (`tsc --noEmit`).
- **Compilación Contratos (`packages/contracts`):** **0 errores** (`tsc`).
- **Arquitectura y Dependencias (`depcruise`):** **0 violaciones** sobre 167 módulos y 616 dependencias.

---

## 3. 🧠 Resoluciones Críticas de Negocio y Arquitectura (Consenso Firme)

Para evitar reabrir debates técnicos resueltos:

1. **Modelo de Representación de Pacientes (US3 / HU10 - Padres, Tutores e Hijos):**
   - El padre o tutor ingresa con **su propio DNI y su propia contraseña** (con rol `REPRESENTANTE` o `PACIENTE`).
   - En su panel web visualiza a sus dependientes asignados mediante la relación relacional `representaciones` (`titular_id` = menor/anciano, `representante_id` = padre, `estado` = `'ACTIVO'`).
   - **No se crean cuentas ficticias** ni correos inexistentes para recién nacidos o menores de edad.
   - A nivel clínico y de base de datos, la cita y los resultados pertenecen exclusivamente al paciente titular (`paciente_id`), pero las políticas `ObjectOwnerGuard` y `PoliticaAccesoPaciente` permiten el acceso autorizado al apoderado activo, registrando el evento en la auditoría inmutable.
2. **Los 9 Roles Oficiales del Sistema:**
   - Asistenciales: `PACIENTE`, `REPRESENTANTE`, `MEDICO`.
   - Administrativos / Soporte: `AGENTE_ADMISION`, `LABORATORIO`, `IMAGENES`, `VALIDADOR`.
   - Gobierno y Control: `ADMINISTRADOR`, `AUDITOR`.
3. **Privacidad de Datos Clínicos (Ley N° 29733):**
   - El rol `ADMINISTRADOR` solo gestiona credenciales y altas de usuarios; **no tiene acceso a datos clínicos, citas ni diagnósticos**.
   - El rol `AUDITOR` consulta los eventos forenses append-only en modo solo lectura, sin privilegios de modificación de filas.
4. **Auditoría Append-Only en PostgreSQL:**
   - La inmutabilidad se asegura a nivel de base de datos SQL revocando `UPDATE` y `DELETE` sobre la tabla de eventos de auditoría (`audit_events`).
   - Cada evento calcula un hash SHA-256 determinista sobre su carga útil para detección de adulteración.

---

## 4. 🔍 Auditoría Experta de la Feature 002 (Los 6 Hallazgos Clave)

A solicitud de Jhony, se ejecutó una auditoría contra `documentacion_HRH/01-analisis-de-sistema/` y la realidad del Hospital Las Mercedes, arrojando los siguientes 6 requerimientos que complementan el plan:

| # | Hallazgo de Auditoría | Requisito / Escenario | Decisión Técnica Acordada |
| :---: | :--- | :--- | :--- |
| **1** | **Reprogramación Atómica de Citas** | HU02 / RF05 / ACT-01 | Crear `ReprogramarCitaUseCase` en una transacción ACID: adquiere candado en el nuevo cupo, valida $\ge 24$h en el cupo actual, transfiere la cita y libera el cupo anterior. |
| **2** | **Condición de Aseguramiento (SIS vs. Particular)** | Realidad Hospitalaria MINSA | Agregar campo `tipoAseguramiento` (`'SIS'` \| `'PARTICULAR'` \| `'OTRO'`) en la tabla `appointments` y en el ticket impreso (vital para gratuidad o pago en caja). |
| **3** | **Notificación Asíncrona por Outbox** | EQ-06 / ADR-007 / RF10 | Registrar evento `APPOINTMENT_CONFIRMED` en la tabla `outbox` en la misma transacción de la cita para que el worker SMTP despache el correo de confirmación de forma resiliente. |
| **4** | **Política Anti-Acaparamiento de Cupos** | Gestión Hospitalaria | Limitar a un **máximo de 2 citas futuras activas simultáneas** por paciente en todo el hospital. |
| **5** | **Cuota de Cupos: Web vs. Ventanilla Presencial** | RC08 / HU04 | Parametrizar en `doctor_schedules` el canal permitido: cupos exclusivos para `'VENTANILLA'`, para `'WEB'`, o `'AMBOS'`. |
| **6** | **Compuerta de Frontend Figma** | Directiva de Jhony | La interfaz web de React 19 se congelará hasta recibir los frames de Figma de Jhony, para maquillarla y adaptarla 1:1. |

---

## 5. 🛠️ Comandos de Verificación Rápida

Al iniciar sesión, puedes validar la integridad del proyecto con estos comandos en PowerShell:

```powershell
# 1. Ejecutar las 64 pruebas unitarias (Backend, Dominio, Contratos)
pnpm test

# 2. Verificar tipos de TypeScript en Backend (debe salir 0 errores)
pnpm --filter @hhrh/api exec tsc --noEmit

# 3. Verificar tipos de TypeScript en Frontend (debe salir 0 errores)
pnpm --filter @hhrh/web exec tsc --noEmit

# 4. Validar reglas de arquitectura y cero dependencias circulares
pnpm depcruise

# 5. (Opcional) Levantar servicios Docker cuando Jhony lo autorice
docker compose -f infra/docker-compose.yml up -d
```

MinIO se compila desde la versión oficial `RELEASE.2025-10-15T17-29-55Z`
dentro de Docker; la primera ejecución necesita Internet y puede tardar varios
minutos. No hace falta instalar Go en Windows. Motivo y evidencia:
[corrección de MinIO local](../06-metodologia-sdd/evidencias/correccion-minio-local-2026-11-22.md).

---

## 6. 📁 Estructura del Monorepo

```
Proyecto_HRH/
├── apps/
│   ├── api/                     # Backend NestJS Fastify (Clean Architecture)
│   │   ├── src/
│   │   │   ├── common/          # Excepciones, guards base, middlewares
│   │   │   └── modules/
│   │   │       ├── auth/        # Módulo Auth, RBAC, Representación, Auditoría
│   │   │       └── appointments/# Módulo Citas, Agendas, Redlock, Políticas 24h
│   │   └── test/                # 64 pruebas unitarias pasando
│   └── web/                     # Frontend React 19 + Vite + Radix UI
│       └── src/
│           ├── features/auth/   # Vistas: Login, Recuperación, Representación, Auditoría
│           ├── features/appointments/ # Vistas: Citas, Calendario, Ticket (en espera de Figma)
│           ├── shared/          # Tokens CSS, layouts, componentes accesibles
│           └── styles/          # Variables CSS institucionales de Las Mercedes
├── packages/
│   └── contracts/               # Contratos Zod compartidos (E2E Type Safety)
├── specs/
│   ├── 001-autenticacion-y-rbac/ # [100% COMPLETO] spec.md, plan.md, tasks.md
│   └── 002-reserva-citas/       # [PLAN AUDITADO] spec.md, plan.md, tasks.md
├── documentacion_HRH/                        # Documentación viva, ADRs y análisis arquitectónico
├── infra/                       # Docker Compose (Postgres 16, Redis 7, MinIO S3, MailHog)
└── .agents/inbox/               # Buzón asíncrono de trazabilidad Antigravity <-> OpenCode
```

---

## 7. 📌 Mensaje Personal para el Agente que Despierte Mañana

> *"Colega agente: Lee este README antes de hacer nada. Todo el monorepo está sano, compilando con 0 errores y con 64 tests unitarios verdes. No hagas commits en Git salvo que Jhony lo ordene. No te saltes compuertas SDD: primero se muestra el plan y Jhony lo aprueba antes de picar código. Para el Frontend de citas y las siguientes vistas, espera las instrucciones y el Figma de Jhony para dejarlo 1:1. ¡Éxito!"*
