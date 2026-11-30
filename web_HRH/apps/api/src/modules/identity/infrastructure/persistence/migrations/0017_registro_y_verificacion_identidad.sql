-- Spec 008 · Registro de pacientes y verificación de identidad por niveles.
--
-- N1 = cuenta básica (autorregistro web): solo citas.
-- N2 = identidad verificada (ventanilla, boleta o solicitud aprobada): citas y resultados.
-- Las cuentas sin fila en account_onboarding se consideran N2 (cuentas existentes y personal).

CREATE TABLE IF NOT EXISTS account_onboarding (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  access_level varchar(2) NOT NULL CHECK (access_level IN ('N1', 'N2')),
  origin varchar(16) NOT NULL CHECK (origin IN ('VENTANILLA', 'WEB')),
  must_change_password boolean NOT NULL DEFAULT false,
  temp_password_expires_at timestamptz,
  registered_by uuid REFERENCES users(id) ON DELETE SET NULL,
  verified_by uuid REFERENCES users(id) ON DELETE SET NULL,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS identity_verification_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status varchar(10) NOT NULL DEFAULT 'PENDIENTE'
    CHECK (status IN ('PENDIENTE', 'APROBADA', 'RECHAZADA')),
  document_front_key varchar(255) NOT NULL,
  document_back_key varchar(255) NOT NULL,
  selfie_key varchar(255) NOT NULL,
  rejection_reason varchar(240),
  reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (status <> 'RECHAZADA' OR char_length(rejection_reason) >= 10)
);

CREATE INDEX IF NOT EXISTS ix_identity_verification_status
  ON identity_verification_requests (status, created_at);

-- Una sola solicitud pendiente por cuenta.
CREATE UNIQUE INDEX IF NOT EXISTS uq_identity_verification_pending
  ON identity_verification_requests (user_id) WHERE status = 'PENDIENTE';

-- Permisos (espejo de domain/services/matriz-permisos.ts).
INSERT INTO permissions (code, resource, action, scope_type, description) VALUES
  ('patient:register', 'patient', 'register', 'GLOBAL', 'Registrar cuentas de pacientes en ventanilla'),
  ('identity:verify', 'identity', 'verify', 'GLOBAL', 'Revisar solicitudes de verificación de identidad'),
  ('identity:request', 'identity', 'request', 'SELF', 'Solicitar la verificación de la propia identidad')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_code, permission_code) VALUES
  ('AGENTE_ADMISION', 'patient:register'),
  ('AGENTE_ADMISION', 'identity:verify'),
  ('PACIENTE', 'identity:request'),
  ('REPRESENTANTE', 'identity:request')
ON CONFLICT DO NOTHING;
