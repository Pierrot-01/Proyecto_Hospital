-- Extensiones requeridas por la feature 001-autenticacion-y-rbac.
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS vector;

-- Rol de aplicación: solo DML. El rol de migraciones es el propietario (hhrh_admin).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'hhrh_app') THEN
    CREATE ROLE hhrh_app LOGIN PASSWORD 'hhrh_dev_password';
  END IF;
END
$$;

GRANT CONNECT ON DATABASE hhrh TO hhrh_app;
GRANT USAGE ON SCHEMA public TO hhrh_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO hhrh_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO hhrh_app;
