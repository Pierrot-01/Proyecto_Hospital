REVOKE UPDATE, DELETE, TRUNCATE ON audit_events FROM hhrh_app;
GRANT INSERT, SELECT ON audit_events TO hhrh_app;
GRANT USAGE, SELECT ON SEQUENCE audit_events_sequence_seq TO hhrh_app;

CREATE VIEW v_audit_visible AS
SELECT e.*
FROM audit_events e
WHERE EXISTS (
  SELECT 1
  FROM auditor_scopes s
  WHERE s.auditor_user_id = nullif(current_setting('app.auditor_user_id', true), '')::uuid
    AND s.revoked_at IS NULL
    AND (
      (s.scope_type = 'MODULE' AND e.resource_type = s.scope_ref)
      OR (s.scope_type = 'PATIENT' AND e.metadata->>'patient_id' = s.scope_ref)
    )
);

GRANT SELECT ON v_audit_visible TO hhrh_app;

CREATE VIEW v_active_representation AS
SELECT r.*
FROM representations r
WHERE r.status = 'ACTIVA'
  AND (r.starts_at IS NULL OR r.starts_at <= now())
  AND (r.ends_at IS NULL OR r.ends_at > now());

GRANT SELECT ON v_active_representation TO hhrh_app;
