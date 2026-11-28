# ADR-011: Enmienda Constitucional — Auditoría de Informes, HTTPS Estricto y Prohibición de Web Storage para JWT

**Fecha:** 2026-11-07  
**Estado:** Aprobado  
**Decisores:** Jhony Sulca Mendoza, Antigravity (Arquitecto)  
**Revisor:** OpenCode (Implementador)  

---

## 1. Contexto y Problema

Durante la revisión cruzada del mensaje #004 en el buzón `.agents/inbox/`, el agente OpenCode detectó dos compromisos regulatorios y una salvaguarda de seguridad presentes en el documento fuente `documentacion_HRH/06-metodologia-sdd/05-constitucion-oficial-proyecto.md` que debían quedar formalmente blindados en `.specify/memory/constitution.md`:

1. La exigencia de trazabilidad y no repudio para informes médicos clínicos (auditoría forense).
2. La obligación de transporte seguro mediante HTTPS estricto en todos los endpoints cliente-servidor.
3. La prohibición explícita de `localStorage` y `sessionStorage` para guardar tokens de sesión (vulnerables a robo por XSS).

Dado que la Constitución tiene estatus de ley suprema inmutable del repositorio, toda adición debe efectuarse mediante enmienda formal aprobada y documentada vía ADR.

---

## 2. Decisión

Se aprueba formalmente la **Enmienda Constitucional #001** a `.specify/memory/constitution.md` incorporando las siguientes tres cláusulas de cumplimiento obligatorio:

1. **Trazabilidad de Informes Clínicos (Ley N° 26842 y Ley N° 29733):**  
   Toda mutación de estado sobre un informe médico o resultado de laboratorio/rayos X (creación, subida a MinIO, validación médica, firma facultativa o rechazo) debe registrar en la tabla de auditoría:
   * `usuario_id` (responsable de la acción)
   * `timestamp` (fecha y hora exacta en UTC)
   * `ip_origen` (dirección IP desde la que se emitió la petición)
   * `estado_anterior` y `estado_nuevo`
2. **Transporte Seguro Estricto (HTTPS & HSTS):**  
   Queda terminantemente prohibido cualquier canal de comunicación en texto plano HTTP en producción. Todos los contratos cliente-servidor exigen HTTPS estricto y encabezados HSTS (*HTTP Strict Transport Security*).
3. **Prohibición Taxativa de Web Storage (`localStorage` / `sessionStorage`) para Autenticación:**  
   Los tokens JWT de sesión se transmiten y almacenan exclusivamente mediante cookies del navegador configuradas con:  
   `HttpOnly; SameSite=Strict; Secure; Path=/api`.  
   Ningún script de frontend tendrá acceso al token en memoria persistente del navegador, mitigando al 100% ataques de exfiltración vía XSS.

---

## 3. Consecuencias

* **Positivas:**
  * Cumplimiento normativo y ético de nivel hospitalario.
  * Inmunidad frente a vulnerabilidades OWASP Top 10 de robo de tokens.
  * Trazabilidad legal completa para auditorías del Ministerio de Salud (MINSA).
* **Mitigación de riesgos:**
  * Los tests unitarios y de integración de cada caso de uso clínico deben incluir la aserción del registro de auditoría (`audit_log`).

