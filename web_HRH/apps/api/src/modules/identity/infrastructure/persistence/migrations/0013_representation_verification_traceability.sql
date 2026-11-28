ALTER TABLE representations
  ADD COLUMN IF NOT EXISTS verification_reference text,
  ADD COLUMN IF NOT EXISTS verification_source varchar(64),
  ADD COLUMN IF NOT EXISTS rejected_by uuid REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS rejected_at timestamptz;

ALTER TABLE representations
  DROP CONSTRAINT IF EXISTS ck_representation_verification_ref_non_blank;

ALTER TABLE representations
  ADD CONSTRAINT ck_representation_verification_ref_non_blank
    CHECK (verification_reference IS NULL OR length(btrim(verification_reference)) > 0);

GRANT SELECT, INSERT, UPDATE, DELETE ON representations TO hhrh_app;
