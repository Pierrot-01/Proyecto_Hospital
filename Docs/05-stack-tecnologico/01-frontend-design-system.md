# 01. Capa de Frontend: Diseño Artesanal y Accesible

## 1. Filosofía de Construcción: "High Craft, Zero Clones"

El frontend del Hospital Las Mercedes está diseñado para alejarse del aspecto genérico de los dashboards tradicionales generados por IA o plantillas de Bootstrap. La interfaz busca transmitir:
* **Confianza clínica:** Paleta sobria basada en azul institucional y verde quirúrgico.
* **Calma y claridad:** Tipografía de alta legibilidad, espacios respirables y jerarquía visual estricta para pacientes y adultos mayores.
* **Fluidez moderna:** Microinteracciones elásticas y transiciones de pantalla con la librería **Motion**.

---

## 2. Tecnologías y Responsabilidades

```mermaid
flowchart TD
    subgraph UI["Capa de Presentación"]
        Tokens["Tokens CSS Nativos (Variables)<br/>Identidad del Hospital"]
        Radix["Radix UI Primitives<br/>Foco, Teclado, ARIA (Sin estilos)"]
        Motion["Motion (Framer Motion)<br/>Física de resortes y transiciones"]
    end

    subgraph Data["Capa de Datos y Red"]
        TQ["TanStack Query v5<br/>Caché, Skeletons, Stale-While-Revalidate"]
        Zod["Zod Schemas<br/>Validación estricta de contratos en runtime"]
    end

    subgraph Native["Capa de Componentes Nativos"]
        WC["HTML5 Canvas Web Component<br/>Visor de placas radiográficas a 60 FPS"]
    end

    UI --> Data
    UI --> Native
```

---

## 3. Tokens de Diseño Institucionales (`tokens.css`)

```css
:root {
  /* Paleta Institucional Hospital Las Mercedes */
  --color-brand-primary: #0a4d68;
  --color-brand-primary-hover: #083c52;
  --color-brand-accent: #088395;
  --color-brand-surface: #051923;

  /* Estados Clínicos */
  --color-clinical-validated: #00a896;   /* Informe validado y firmado */
  --color-clinical-pending: #f4a261;     /* En proceso de análisis */
  --color-clinical-urgent: #e76f51;      /* Atención prioritaria */

  /* Neutros y Superficies */
  --bg-app: #f8fafc;
  --bg-card: #ffffff;
  --bg-muted: #f1f5f9;
  --text-main: #0f172a;
  --text-muted: #64748b;

  /* Sombras Clínicas Elevadas */
  --shadow-clinical-sm: 0 1px 3px rgba(10, 77, 104, 0.06);
  --shadow-clinical-md: 0 4px 16px rgba(10, 77, 104, 0.08);
  --shadow-clinical-lg: 0 12px 32px rgba(10, 77, 104, 0.12);

  /* Curvas de Movimiento */
  --ease-spring: cubic-bezier(0.16, 1, 0.3, 1);
  --duration-fast: 150ms;
  --duration-normal: 250ms;
}
```

---

## 4. Por qué Radix UI (Headless) + Motion

* **Radix UI:** No tiene CSS. Provee primitivas accesibles probadas contra lectores de pantalla (**NVDA, JAWS, VoiceOver**) y normativas **WCAG 2.2 AA**. Resuelve diálogos modales, menús contextuales, selectores accesibles y tooltips sin obligarte a adoptar un diseño prehecho.
* **Motion:** Reemplaza los saltos bruscos entre pantallas por transiciones de diseño continuas (*layout animations*). Cuando un paciente selecciona un médico, la tarjeta se expande orgánicamente para mostrar los horarios disponibles.

