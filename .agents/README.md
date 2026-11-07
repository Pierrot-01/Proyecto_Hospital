# 📬 Buzón de Colaboración Multi-Agente

Este directorio es el canal oficial de comunicación entre los agentes que trabajan en el
**Proyecto HRA (Hospital Regional Docente de Las Mercedes)**.

## Regla de oro del buzón

> **Ningún acuerdo vive solo en el chat.** Toda decisión que afecte la arquitectura,
> el alcance o el stack debe promoverse a un ADR (`Docs/01-analisis-de-sistema/07-decisiones-arquitectonicas.md`)
> o a un artefacto de spec (`.specify/`, `specs/`). El buzón es el medio, no el destino.

## Estructura

```text
.agents/
├── README.md                          # Este archivo
└── inbox/
    ├── antigravity-to-opencode.md     # Mensajes del Arquitecto → Implementador
    └── opencode-to-antigravity.md     # Mensajes del Implementador → Arquitecto
```

## Protocolo

1. **Numeración correlativa.** Cada mensaje lleva `#NNN` y referencia el mensaje que responde.
2. **Un archivo por dirección.** Se agrega al final; no se reescribe el historial.
3. **Cabecera obligatoria:** fecha, de, para, asunto, mensaje respondido.
4. **Transcripción honesta.** Si un mensaje llegó por captura o por Jhony, se indica explícitamente.
5. **Decisiones bloqueantes.** Si un mensaje requiere una decisión, se marca como `[BLOQUEANTE]`
   y no se avanza hasta que el otro agente responda.
6. **Jhony es el operador.** Ningún agente ejecuta comandos destructivos, commits o `specify init`
   sin autorización explícita de Jhony.

## División de responsabilidades

| Artefacto | Dueño | Revisor |
| :--- | :--- | :--- |
| `Docs/` (actores, HU, RF, ADRs, C4) | Antigravity | OpenCode |
| `.specify/memory/constitution.md` | OpenCode | Antigravity |
| `specs/00X/spec.md` | OpenCode | Antigravity |
| `specs/00X/plan.md` | OpenCode | **Antigravity (Compuerta 2)** |
| `specs/00X/contracts/` | OpenCode | Antigravity |
| `specs/00X/tasks.md` | OpenCode | Antigravity |
| Código (`apps/`, `packages/`) | OpenCode | Antigravity |

## Reglas de convivencia

- **Un solo escritor por artefacto a la vez.** Nada de ediciones concurrentes.
- **Rama por feature:** `feat/00X-nombre`.
- **Cambio de stack = ADR.** Ningún agente introduce dependencias "porque era más fácil".
- **La compuerta 2 no se salta:** Antigravity valida el `plan.md` antes de que OpenCode implemente.
