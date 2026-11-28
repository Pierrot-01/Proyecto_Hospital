CREATE TYPE audit_result AS ENUM ('SUCCESS', 'DENIED', 'ERROR');

CREATE TABLE audit_events (
  id uuid PRIMARY KEY,
  sequence bigserial NOT NULL UNIQUE,
  event_type varchar(64) NOT NULL,
  actor_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  actor_roles text[] NOT NULL DEFAULT '{}'::text[],
  action varchar(80) NOT NULL,
  resource_type varchar(40) NOT NULL,
  resource_id varchar(64),
  result audit_result NOT NULL,
  ip_origin varchar(45) NOT NULL,
  user_agent varchar(400),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  prev_hash char(64),
  hash char(64) NOT NULL UNIQUE
);
CREATE INDEX ix_audit_actor_time ON audit_events (actor_user_id, occurred_at DESC);
CREATE INDEX ix_audit_resource_time ON audit_events (resource_type, resource_id, occurred_at DESC);
CREATE INDEX ix_audit_type_time ON audit_events (event_type, occurred_at DESC);
CREATE INDEX ix_audit_occurred ON audit_events (occurred_at DESC);
CREATE INDEX ix_audit_metadata ON audit_events USING gin (metadata);
