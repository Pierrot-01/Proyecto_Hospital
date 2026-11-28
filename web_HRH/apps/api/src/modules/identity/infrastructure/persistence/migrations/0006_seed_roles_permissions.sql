-- Seed fijo e idempotente del catálogo de roles, permisos y matriz Rol-Permiso.
-- Fuente de verdad: specs/001-autenticacion-y-rbac/data-model.md §3.

INSERT INTO roles (code, name, description, is_system) VALUES
  ('PACIENTE', 'Paciente', 'Acceso a sus propios datos, citas e informes.', true),
  ('REPRESENTANTE', 'Representante', 'Acceso a los datos de los pacientes que representa.', true),
  ('AGENTE_ADMISION', 'Agente de admisión', 'Gestiona pacientes, citas y solicitudes de representación.', true),
  ('LABORATORIO', 'Laboratorio', 'Registra resultados de laboratorio de pacientes asignados.', true),
  ('IMAGENES', 'Imágenes', 'Registra estudios de imágenes de pacientes asignados.', true),
  ('VALIDADOR', 'Validador', 'Valida informes clínicos de pacientes asignados.', true),
  ('MEDICO', 'Médico', 'Valida y firma informes clínicos de pacientes asignados.', true),
  ('ADMINISTRADOR', 'Administrador', 'Administra cuentas, roles y alcances de auditoría. Sin permisos clínicos.', true),
  ('AUDITOR', 'Auditor', 'Consulta metadatos de auditoría dentro de su alcance. Sin acceso clínico.', true)
ON CONFLICT (code) DO NOTHING;

INSERT INTO permissions (code, resource, action, scope_type, description) VALUES
  ('session:create', 'session', 'create', 'GLOBAL', 'Iniciar sesión'),
  ('session:read:self', 'session', 'read', 'SELF', 'Consultar sesiones propias'),
  ('session:revoke:self', 'session', 'revoke', 'SELF', 'Revocar sesiones propias'),
  ('session:revoke:any', 'session', 'revoke', 'GLOBAL', 'Revocar sesiones de cualquier usuario'),
  ('password:change:self', 'password', 'change', 'SELF', 'Cambiar la contraseña propia'),
  ('patient:read:self', 'patient', 'read', 'SELF', 'Consultar datos propios'),
  ('patient:read:represented', 'patient', 'read', 'REPRESENTED', 'Consultar datos representados'),
  ('patient:read:assigned', 'patient', 'read', 'ASSIGNED', 'Consultar pacientes asignados'),
  ('patient:manage', 'patient', 'manage', 'GLOBAL', 'Gestionar pacientes'),
  ('appointment:read:self', 'appointment', 'read', 'SELF', 'Consultar citas propias'),
  ('appointment:read:represented', 'appointment', 'read', 'REPRESENTED', 'Consultar citas representadas'),
  ('appointment:manage', 'appointment', 'manage', 'GLOBAL', 'Gestionar citas'),
  ('lab_result:write', 'lab_result', 'write', 'ASSIGNED', 'Registrar resultados de laboratorio'),
  ('imaging_study:write', 'imaging_study', 'write', 'ASSIGNED', 'Registrar estudios de imágenes'),
  ('report:read:assigned', 'report', 'read', 'ASSIGNED', 'Consultar informes asignados'),
  ('report:read:self', 'report', 'read', 'SELF', 'Consultar informes propios'),
  ('report:read:represented', 'report', 'read', 'REPRESENTED', 'Consultar informes representados'),
  ('report:validate', 'report', 'validate', 'ASSIGNED', 'Validar informes'),
  ('report:sign', 'report', 'sign', 'ASSIGNED', 'Firmar informes'),
  ('user:manage', 'user', 'manage', 'GLOBAL', 'Gestionar cuentas'),
  ('role:assign', 'role', 'assign', 'GLOBAL', 'Asignar roles'),
  ('representation:request:self', 'representation', 'request', 'SELF', 'Solicitar representación'),
  ('representation:approve', 'representation', 'approve', 'GLOBAL', 'Aprobar representaciones'),
  ('representation:revoke:self', 'representation', 'revoke', 'SELF', 'Revocar representaciones propias'),
  ('audit:read:scoped', 'audit', 'read', 'SCOPED', 'Consultar auditoría dentro del alcance'),
  ('audit:scope:manage', 'audit_scope', 'manage', 'GLOBAL', 'Gestionar alcances de auditoría')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_code, permission_code) VALUES
  -- PACIENTE (9)
  ('PACIENTE', 'session:create'),
  ('PACIENTE', 'session:read:self'),
  ('PACIENTE', 'session:revoke:self'),
  ('PACIENTE', 'password:change:self'),
  ('PACIENTE', 'patient:read:self'),
  ('PACIENTE', 'appointment:read:self'),
  ('PACIENTE', 'report:read:self'),
  ('PACIENTE', 'representation:request:self'),
  ('PACIENTE', 'representation:revoke:self'),
  -- REPRESENTANTE (7)
  ('REPRESENTANTE', 'session:create'),
  ('REPRESENTANTE', 'session:read:self'),
  ('REPRESENTANTE', 'session:revoke:self'),
  ('REPRESENTANTE', 'password:change:self'),
  ('REPRESENTANTE', 'patient:read:represented'),
  ('REPRESENTANTE', 'appointment:read:represented'),
  ('REPRESENTANTE', 'report:read:represented'),
  -- AGENTE_ADMISION (7)
  ('AGENTE_ADMISION', 'session:create'),
  ('AGENTE_ADMISION', 'session:read:self'),
  ('AGENTE_ADMISION', 'session:revoke:self'),
  ('AGENTE_ADMISION', 'password:change:self'),
  ('AGENTE_ADMISION', 'patient:manage'),
  ('AGENTE_ADMISION', 'appointment:manage'),
  ('AGENTE_ADMISION', 'representation:approve'),
  -- LABORATORIO (6)
  ('LABORATORIO', 'session:create'),
  ('LABORATORIO', 'session:read:self'),
  ('LABORATORIO', 'session:revoke:self'),
  ('LABORATORIO', 'password:change:self'),
  ('LABORATORIO', 'patient:read:assigned'),
  ('LABORATORIO', 'lab_result:write'),
  -- IMAGENES (6)
  ('IMAGENES', 'session:create'),
  ('IMAGENES', 'session:read:self'),
  ('IMAGENES', 'session:revoke:self'),
  ('IMAGENES', 'password:change:self'),
  ('IMAGENES', 'patient:read:assigned'),
  ('IMAGENES', 'imaging_study:write'),
  -- VALIDADOR (7)
  ('VALIDADOR', 'session:create'),
  ('VALIDADOR', 'session:read:self'),
  ('VALIDADOR', 'session:revoke:self'),
  ('VALIDADOR', 'password:change:self'),
  ('VALIDADOR', 'patient:read:assigned'),
  ('VALIDADOR', 'report:read:assigned'),
  ('VALIDADOR', 'report:validate'),
  -- MEDICO (8)
  ('MEDICO', 'session:create'),
  ('MEDICO', 'session:read:self'),
  ('MEDICO', 'session:revoke:self'),
  ('MEDICO', 'password:change:self'),
  ('MEDICO', 'patient:read:assigned'),
  ('MEDICO', 'report:read:assigned'),
  ('MEDICO', 'report:validate'),
  ('MEDICO', 'report:sign'),
  -- ADMINISTRADOR (8)
  ('ADMINISTRADOR', 'session:create'),
  ('ADMINISTRADOR', 'session:read:self'),
  ('ADMINISTRADOR', 'session:revoke:self'),
  ('ADMINISTRADOR', 'session:revoke:any'),
  ('ADMINISTRADOR', 'password:change:self'),
  ('ADMINISTRADOR', 'user:manage'),
  ('ADMINISTRADOR', 'role:assign'),
  ('ADMINISTRADOR', 'audit:scope:manage'),
  -- AUDITOR (5)
  ('AUDITOR', 'session:create'),
  ('AUDITOR', 'session:read:self'),
  ('AUDITOR', 'session:revoke:self'),
  ('AUDITOR', 'password:change:self'),
  ('AUDITOR', 'audit:read:scoped')
ON CONFLICT (role_code, permission_code) DO NOTHING;

-- La aplicación nunca modifica el catálogo ni la matriz: solo lectura.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON roles FROM hhrh_app;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON permissions FROM hhrh_app;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON role_permissions FROM hhrh_app;
GRANT SELECT ON roles, permissions, role_permissions TO hhrh_app;
