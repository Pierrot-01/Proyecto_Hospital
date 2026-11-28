---
name: hrh-revision-figma
description: Auditar un prototipo Figma del Hospital Las Mercedes contra sus historias de aceptación, permisos y sistema visual antes de entregarlo a frontend.
---

Revisa el frame, sus variantes y conexiones visibles junto al SDD de la misma pantalla. Si solo recibes una captura, declara pendientes las interacciones que no puedas inspeccionar. Para cada discrepancia indica frame, acción que la reproduce, fuente, comportamiento observado y ajuste mínimo.

Recorre un caso permitido y uno denegado cuando el SDD distinga permisos. Comprueba especialmente el dependiente seleccionado, la revocación, el resultado pendiente sin descarga, el conflicto al reservar y los motivos de rechazo visibles solo para personal autorizado. Distingue la representación visual de una denegación de la verificación de seguridad en el backend.

Revisa contraste de las parejas reales de colores, etiqueta visible de campos, error asociado al campo, orden del foco, salida del diálogo, retorno al disparador y legibilidad con el ancho reducido que corresponda. Verifica que los estados sean comprensibles por texto además de por color. Si una medición o interacción no está disponible, identifícala como pendiente. No atribuyas al prototipo certificación de accesibilidad ni rendimiento del visor.

Contrasta cada pantalla con la ficha correspondiente del [catálogo](../../catalogo-pantallas-figma.md). En la entrega distingue lo observado, lo especificado para desarrollo y las decisiones pendientes. Conserva los nombres de los componentes y las variantes existentes cuando el ajuste afecte solo a un campo o estado.
