BEGIN;

ALTER TABLE "clinics"
  ADD COLUMN "creation_operation_id" UUID,
  ADD COLUMN "creation_fingerprint" VARCHAR(64);

CREATE UNIQUE INDEX "clinics_creation_operation_id_key" ON "clinics" ("creation_operation_id");

COMMIT;
