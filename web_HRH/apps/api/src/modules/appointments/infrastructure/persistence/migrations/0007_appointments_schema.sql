-- Migration 0007: Esquema de Especialidades, Médicos, Agendas y Citas Médicas
-- Sistema Web para la Gestión de Citas Médicas y Entrega de Resultados
-- Hospital Regional Docente de Las Mercedes (Chiclayo)

CREATE TYPE appointment_status AS ENUM (
  'RESERVADA',
  'CANCELADA',
  'CANCELADA_HOSPITAL',
  'ATENDIDA',
  'AUSENTE'
);

CREATE TYPE booking_channel AS ENUM ('WEB', 'VENTANILLA');

-- 1. Tabla de Especialidades Médicas
CREATE TABLE IF NOT EXISTS specialties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(32) NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  description VARCHAR(255) NOT NULL,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_specialties_active ON specialties(active);

-- 2. Tabla de Médicos
CREATE TABLE IF NOT EXISTS doctors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  specialty_id UUID NOT NULL REFERENCES specialties(id) ON DELETE RESTRICT,
  cmp_number VARCHAR(20) NOT NULL UNIQUE,
  rne_number VARCHAR(20),
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_doctors_specialty ON doctors(specialty_id, active);
CREATE INDEX IF NOT EXISTS ix_doctors_user ON doctors(user_id);

-- 3. Tabla de Agendas y Turnos Médicos
CREATE TABLE IF NOT EXISTS doctor_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id UUID NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  day_of_week SMALLINT NOT NULL, -- 1=Lunes .. 7=Domingo
  start_time VARCHAR(5) NOT NULL,
  end_time VARCHAR(5) NOT NULL,
  slot_duration_minutes INTEGER NOT NULL DEFAULT 20,
  consultorio VARCHAR(80) NOT NULL,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_doctor_schedules_doctor_day ON doctor_schedules(doctor_id, day_of_week, active);

-- 4. Tabla de Citas Médicas con Restricción Anti-Doble Reserva
CREATE TABLE IF NOT EXISTS appointments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(24) NOT NULL UNIQUE,
  patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
  doctor_id UUID NOT NULL REFERENCES doctors(id) ON DELETE RESTRICT,
  specialty_id UUID NOT NULL REFERENCES specialties(id) ON DELETE RESTRICT,
  date_time TIMESTAMPTZ NOT NULL,
  status appointment_status NOT NULL DEFAULT 'RESERVADA',
  consultorio VARCHAR(80) NOT NULL,
  booking_channel booking_channel NOT NULL DEFAULT 'WEB',
  booked_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  cancellation_reason VARCHAR(255),
  cancelled_at TIMESTAMPTZ,
  cancelled_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  version INTEGER NOT NULL DEFAULT 1
);

-- REGLA DE ORO DE CONCURRENCIA: Índice Único Condicional (Cero Doble Reserva)
CREATE UNIQUE INDEX IF NOT EXISTS uq_appointments_doctor_slot_active
  ON appointments (doctor_id, date_time)
  WHERE status NOT IN ('CANCELADA', 'CANCELADA_HOSPITAL');

CREATE INDEX IF NOT EXISTS ix_appointments_patient_time ON appointments(patient_id, date_time);
CREATE INDEX IF NOT EXISTS ix_appointments_doctor_time ON appointments(doctor_id, date_time);
CREATE INDEX IF NOT EXISTS ix_appointments_status ON appointments(status);

-- 5. Secuencia atómica para generación de correlativos de citas sin colisión (A04)
CREATE SEQUENCE IF NOT EXISTS appointment_code_seq START WITH 1 INCREMENT BY 1;

