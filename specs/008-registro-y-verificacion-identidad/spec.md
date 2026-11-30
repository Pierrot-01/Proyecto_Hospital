# Feature Specification: Registro de Pacientes y Verificación de Identidad por Niveles

**Feature Branch**: `008-registro-y-verificacion-identidad`
**Feature ID**: `008`
**Created**: 2026-11-29
**Status**: Aprobada (Compuerta 1 superada por el director el 2026-11-29) · Implementada
**Hospital**: Hospital Regional de Ayacucho "Miguel Ángel Mariscal Llerena" (Huamanga)
**Author / Project Director**: Jhony Alberto Sulca Mendoza
**Architectural System**: Sistema Web para la Gestión de Citas Médicas y Entrega de Resultados (UNSCH · IS-488)
**Relacionada con**: `001-autenticacion-y-rbac` (supuesto de registro en ventanilla), `002-reserva-citas` (boleta de atención), `006-entrega-resultados-minio`

---

## 1. Contexto y Problema

La especificación 001 supone que las cuentas de pacientes nacen en ventanilla y que la Boleta de
Atención entrega una clave temporal de primer acceso. La implementación actual solo permite que
el **Administrador** cree cuentas, con enlace de activación por correo. Esto genera tres problemas:

1. **El paciente no puede obtener su cuenta donde ocurre la atención** (ventanilla o caja).
2. **No existe autorregistro**: quien quiere reservar desde casa debe acudir primero al hospital.
3. **Crear una cuenta da acceso completo**: si se habilitara el autorregistro tal cual, cualquier
   persona que conozca un DNI ajeno podría ver resultados clínicos (suplantación).

Esta especificación introduce **acceso por niveles**: crear una cuenta habilita solo las citas, y
los resultados clínicos se desbloquean cuando la identidad se verifica, en persona o mediante una
solicitud revisada por Admisión.

## 2. Historias de Usuario

| ID | Historia | Prioridad |
|---|---|---|
| HU-R1 | Como **agente de admisión**, quiero crear la cuenta de un paciente en ventanilla tras validar su DNI, para entregarle su acceso al portal. | P1 |
| HU-R2 | Como **paciente**, quiero que al emitirse mi Boleta de Atención se cree mi cuenta automáticamente con una clave temporal impresa, para no hacer otro trámite. | P1 |
| HU-R3 | Como **persona sin cuenta**, quiero registrarme en el portal con mi DNI para reservar citas desde casa. | P1 |
| HU-R4 | Como **paciente registrado en la web**, quiero solicitar la verificación de mi identidad con fotos de mi DNI para acceder a mis resultados. | P1 |
| HU-R5 | Como **agente de admisión**, quiero revisar las solicitudes de verificación y aprobarlas o rechazarlas con motivo. | P1 |
| HU-R6 | Como **representante legal**, quiero registrar el DNI del menor junto con el mío y adjuntar la constancia, para gestionar sus citas y resultados. | P2 |

## 3. Niveles de acceso

| Nivel | Cómo se alcanza | Permite |
|---|---|---|
| **N1 · Cuenta básica** | Autorregistro web | Reservar, ver y cancelar sus citas. **Sin acceso a resultados.** |
| **N2 · Identidad verificada** | Registro en ventanilla, boleta automática, o solicitud de verificación aprobada por Admisión | Todo lo de N1 **y** ver y descargar sus resultados clínicos validados |

## 4. Escenarios y Criterios de Aceptación (Given / When / Then)

### User Story 1 — Registro en ventanilla (P1)
1. **Given** un agente de admisión autenticado y un DNI sin cuenta, **When** valida la identidad
   (`ValidadorIdentidadPort`) y registra al paciente, **Then** se crea una cuenta **ACTIVA** con
   rol `PACIENTE`, nivel **N2**, y una clave temporal que se muestra **una sola vez**.
2. **Given** el agente de admisión, **When** intenta crear una cuenta con un rol distinto de
   `PACIENTE`, **Then** el sistema lo rechaza con `403` (las altas de personal siguen siendo del
   Administrador).

### User Story 2 — Cuenta automática con la Boleta de Atención (P1)
1. **Given** un paciente sin cuenta al que Admisión le reserva una cita presencial, **When** se
   emite su Boleta de Atención, **Then** el sistema crea su cuenta (N2) e imprime en la boleta su
   usuario (DNI) y la clave temporal.
2. **Given** un paciente que **ya tiene cuenta**, **When** se emite una nueva boleta, **Then** la
   boleta **no** incluye clave alguna.
3. El disparador es la **emisión de la boleta**, no el pago (los pacientes SIS no pagan).

### User Story 3 — Autorregistro web (P1)
1. **Given** una persona sin cuenta, **When** registra DNI, **fecha de emisión del DNI**, nombres y
   correo o celular, y confirma el código enviado, **Then** se crea una cuenta **N1**.
2. **Given** un DNI que ya tiene cuenta, **When** se intenta un autorregistro, **Then** el sistema
   responde de forma genérica y orienta a recuperar la contraseña o acudir a ventanilla (no revela
   si el DNI existe).
3. **Given** cinco intentos fallidos de validación en 15 minutos, **When** se intenta otro, **Then**
   se bloquea temporalmente (misma política que el login).

### User Story 4 — Solicitud de verificación de identidad (P1)
1. **Given** un paciente N1, **When** intenta abrir **Mis resultados**, **Then** ve un aviso y el
   botón **Solicitar verificación**, sin datos clínicos.
2. **Given** un paciente N1, **When** envía foto del DNI (anverso y reverso) y una selfie sosteniendo
   el DNI, **Then** se crea una solicitud `PENDIENTE` y las imágenes se guardan cifradas en MinIO
   (bucket de evidencias), sin URL pública.

### User Story 5 — Revisión por Admisión (P1)
1. **Given** una solicitud `PENDIENTE`, **When** el agente la aprueba, **Then** la cuenta pasa a
   **N2** y queda registrado quién aprobó y cuándo (auditoría).
2. **Given** una solicitud `PENDIENTE`, **When** el agente la rechaza, **Then** debe indicar un
   motivo de al menos 10 caracteres, visible para el paciente.
3. Las imágenes de verificación se conservan solo el tiempo que fije la política de retención y
   luego se eliminan.

### User Story 6 — Representante legal (P2)
1. **Given** un representante con cuenta propia, **When** registra el DNI del menor, su relación y
   la constancia (partida de nacimiento o resolución de tutela), **Then** se crea una solicitud de
   representación `PENDIENTE` que Admisión aprueba con el flujo existente (`representation:approve`).

## 5. Requisitos No Funcionales y Restricciones

- **Seguridad:** el nivel de acceso se verifica en el servidor en cada consulta de resultados
  (`PoliticaAccesoResultado`); el frontend solo oculta opciones.
- **Privacidad (Ley N.° 29733):** las fotos de DNI son datos personales sensibles; acceso
  restringido a Admisión y Auditoría, sin URLs públicas permanentes.
- **Clave temporal:** generada con aleatoriedad criptográfica, nunca almacenada en texto plano,
  válida por tiempo limitado y con **cambio obligatorio** en el primer inicio de sesión.
- **Reutilización:** la revisión de solicitudes sigue el mismo patrón que las representaciones
  (estado `PENDIENTE` → aprobada o rechazada con constancia y auditoría).
- **Simulación académica:** `ValidadorIdentidadPort` (RENIEC) opera con un adaptador simulado.

## 6. Casos Límite

| Caso | Comportamiento esperado |
|---|---|
| El mismo DNI se registra en web y luego en ventanilla | La ventanilla eleva la cuenta existente a N2; no crea una segunda |
| Fotos ilegibles | Admisión rechaza con motivo; el paciente puede reenviar |
| Clave temporal vencida | El paciente solicita una nueva en ventanilla o por recuperación de contraseña |
| Representante sin constancia | La solicitud se rechaza (regla vigente de 001) |

## 7. Fuera de alcance

- Verificación biométrica automática (reconocimiento facial).
- Integración real con RENIEC (se mantiene simulada).
