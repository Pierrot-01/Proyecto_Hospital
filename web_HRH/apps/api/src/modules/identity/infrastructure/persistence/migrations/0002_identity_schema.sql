CREATE TYPE user_status AS ENUM ('ACTIVO', 'INACTIVO', 'BLOQUEADO');
CREATE TYPE session_status AS ENUM ('ACTIVA', 'CERRADA', 'EXPIRADA', 'REVOCADA');
CREATE TYPE representation_status AS ENUM ('PENDIENTE', 'ACTIVA', 'RECHAZADA', 'REVOCADA', 'VENCIDA');
CREATE TYPE representation_scope AS ENUM ('CITAS', 'RESULTADOS', 'DATOS_PERSONALES');
CREATE TYPE permission_scope AS ENUM ('GLOBAL', 'SELF', 'REPRESENTED', 'ASSIGNED', 'SCOPED');
CREATE TYPE auditor_scope_type AS ENUM ('MODULE', 'PATIENT');

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_type varchar(12) NOT NULL CHECK (document_type IN ('DNI', 'CE', 'PASAPORTE')),
  document_number varchar(20) NOT NULL CHECK (document_number ~ '^[A-Za-z0-9]{6,20}$'),
  first_name varchar(120) NOT NULL,
  last_name varchar(120) NOT NULL,
  email varchar(254),
  phone varchar(20),
  password_hash text NOT NULL CHECK (length(password_hash) >= 60),
  status user_status NOT NULL DEFAULT 'INACTIVO',
  failed_attempts smallint NOT NULL DEFAULT 0 CHECK (failed_attempts >= 0),
  last_failed_at timestamptz,
  locked_until timestamptz,
  password_changed_at timestamptz,
  last_login_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  version integer NOT NULL DEFAULT 1,
  CONSTRAINT ck_users_locked CHECK (status <> 'BLOQUEADO' OR locked_until IS NOT NULL)
);
CREATE UNIQUE INDEX uq_users_document ON users (document_type, document_number);
CREATE UNIQUE INDEX uq_users_email ON users (email) WHERE email IS NOT NULL;
CREATE INDEX ix_users_status ON users (status);
CREATE INDEX ix_users_locked_until ON users (locked_until) WHERE locked_until IS NOT NULL;

CREATE TABLE roles (
  code varchar(32) PRIMARY KEY,
  name varchar(80) NOT NULL UNIQUE,
  description varchar(240) NOT NULL,
  is_system boolean NOT NULL DEFAULT true
);

CREATE TABLE permissions (
  code varchar(64) PRIMARY KEY,
  resource varchar(40) NOT NULL,
  action varchar(40) NOT NULL,
  scope_type permission_scope NOT NULL,
  description varchar(240) NOT NULL
);
CREATE INDEX ix_permissions_resource_action ON permissions (resource, action);

CREATE TABLE role_permissions (
  role_code varchar(32) NOT NULL REFERENCES roles(code) ON DELETE RESTRICT,
  permission_code varchar(64) NOT NULL REFERENCES permissions(code) ON DELETE RESTRICT,
  PRIMARY KEY (role_code, permission_code)
);

CREATE TABLE user_roles (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_code varchar(32) NOT NULL REFERENCES roles(code) ON DELETE RESTRICT,
  assigned_by uuid REFERENCES users(id) ON DELETE SET NULL,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, role_code)
);

CREATE TABLE sessions (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  refresh_token_hash char(64) NOT NULL UNIQUE,
  csrf_secret_hash char(64) NOT NULL,
  ip_origin varchar(45) NOT NULL,
  user_agent varchar(400),
  status session_status NOT NULL DEFAULT 'ACTIVA',
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  absolute_expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  revoked_reason varchar(120),
  CONSTRAINT ck_sessions_expiry CHECK (absolute_expires_at > created_at),
  CONSTRAINT ck_sessions_revoked CHECK (status <> 'REVOCADA' OR revoked_at IS NOT NULL)
);
CREATE INDEX ix_sessions_user_status ON sessions (user_id, status);
CREATE INDEX ix_sessions_expiry ON sessions (absolute_expires_at) WHERE status = 'ACTIVA';

CREATE TABLE password_reset_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash char(64) NOT NULL UNIQUE,
  requested_ip varchar(45),
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_reset_expiry CHECK (expires_at <= created_at + interval '30 minutes')
);
CREATE UNIQUE INDEX uq_password_reset_active ON password_reset_tokens (user_id) WHERE used_at IS NULL;

CREATE TABLE patients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid UNIQUE REFERENCES users(id) ON DELETE SET NULL,
  document_type varchar(12) NOT NULL CHECK (document_type IN ('DNI', 'CE', 'PASAPORTE')),
  document_number varchar(20) NOT NULL,
  first_name varchar(120) NOT NULL,
  last_name varchar(120) NOT NULL,
  birth_date date NOT NULL,
  legal_guardian_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_patients_guardian CHECK (legal_guardian_user_id IS NULL OR legal_guardian_user_id <> user_id)
);
CREATE UNIQUE INDEX uq_patients_document ON patients (document_type, document_number);
CREATE INDEX ix_patients_user_id ON patients (user_id);

CREATE TABLE representations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
  representative_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  status representation_status NOT NULL DEFAULT 'PENDIENTE',
  starts_at timestamptz,
  ends_at timestamptz,
  requested_by uuid REFERENCES users(id) ON DELETE SET NULL,
  granted_by uuid REFERENCES users(id) ON DELETE SET NULL,
  revoked_by uuid REFERENCES users(id) ON DELETE SET NULL,
  revoked_at timestamptz,
  rejection_reason varchar(240),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_representation_window CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at > starts_at),
  CONSTRAINT ck_representation_approved CHECK (status <> 'ACTIVA' OR (starts_at IS NOT NULL AND granted_by IS NOT NULL)),
  CONSTRAINT ck_representation_revoked CHECK (status <> 'REVOCADA' OR revoked_at IS NOT NULL),
  CONSTRAINT ck_representation_rejected CHECK (status <> 'RECHAZADA' OR rejection_reason IS NOT NULL)
);
CREATE UNIQUE INDEX uq_representation_active ON representations (patient_id, representative_user_id) WHERE status = 'ACTIVA';
CREATE INDEX ix_representations_representative ON representations (representative_user_id, status);
CREATE INDEX ix_representations_patient ON representations (patient_id, status);
CREATE INDEX ix_representations_expiry ON representations (ends_at) WHERE status = 'ACTIVA';

CREATE TABLE representation_scopes (
  representation_id uuid NOT NULL REFERENCES representations(id) ON DELETE CASCADE,
  scope_code representation_scope NOT NULL,
  PRIMARY KEY (representation_id, scope_code)
);

CREATE TABLE representation_evidence (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  representation_id uuid NOT NULL REFERENCES representations(id) ON DELETE CASCADE,
  object_key text NOT NULL UNIQUE,
  mime_type varchar(100) NOT NULL CHECK (mime_type IN ('application/pdf', 'image/jpeg', 'image/png')),
  sha256 char(64) NOT NULL,
  size_bytes bigint NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 10485760),
  uploaded_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_representation_evidence_representation ON representation_evidence (representation_id);

CREATE TABLE auditor_scopes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auditor_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  scope_type auditor_scope_type NOT NULL,
  scope_ref varchar(64) NOT NULL,
  granted_by uuid REFERENCES users(id) ON DELETE SET NULL,
  granted_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);
CREATE UNIQUE INDEX uq_auditor_scope_active ON auditor_scopes (auditor_user_id, scope_type, scope_ref) WHERE revoked_at IS NULL;
