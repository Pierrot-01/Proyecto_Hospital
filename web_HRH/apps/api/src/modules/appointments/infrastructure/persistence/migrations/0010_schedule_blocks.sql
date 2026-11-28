CREATE TABLE IF NOT EXISTS "doctor_schedule_blocks" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "doctor_id" uuid NOT NULL REFERENCES "doctors"("id") ON DELETE CASCADE,
  "date" varchar(10) NOT NULL,
  "reason" text NOT NULL,
  "blocked_by_user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
  "active" boolean NOT NULL DEFAULT true,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "unblocked_at" timestamp with time zone,
  "unblocked_by_user_id" uuid REFERENCES "users"("id") ON DELETE RESTRICT
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_doctor_schedule_block_active"
ON "doctor_schedule_blocks" ("doctor_id", "date")
WHERE "active" = true;

CREATE INDEX IF NOT EXISTS "ix_doctor_schedule_blocks_lookup"
ON "doctor_schedule_blocks" ("doctor_id", "date", "active");
