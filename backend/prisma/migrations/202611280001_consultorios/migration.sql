BEGIN;

CREATE TABLE "clinics" (
    "id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    CONSTRAINT "clinics_pkey" PRIMARY KEY ("id")
);

INSERT INTO "clinics" ("id", "name")
VALUES ('00000000-0000-4000-8000-000000000001', 'Consultorio NutriBalance');

ALTER TABLE "users" ADD COLUMN "clinic_id" UUID NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001';
ALTER TABLE "patients" ADD COLUMN "clinic_id" UUID NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001';
ALTER TABLE "appointments" ADD COLUMN "clinic_id" UUID NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001';

CREATE UNIQUE INDEX "patients_clinic_id_document_number_key" ON "patients"("clinic_id", "document_number");
CREATE UNIQUE INDEX "patients_id_clinic_id_key" ON "patients"("id", "clinic_id");
CREATE INDEX "patients_clinic_id_last_name_first_name_id_idx" ON "patients"("clinic_id", "last_name", "first_name", "id");
CREATE INDEX "appointments_clinic_id_starts_at_id_idx" ON "appointments"("clinic_id", "starts_at", "id");
DROP INDEX "patients_document_number_key";
DROP INDEX "patients_last_name_first_name_id_idx";
DROP INDEX "appointments_starts_at_id_idx";
DROP INDEX "appointments_active_slot_unique";
CREATE UNIQUE INDEX "appointments_active_slot_unique" ON "appointments"("clinic_id", "starts_at")
WHERE "status" <> 'cancelled';

ALTER TABLE "users" ADD CONSTRAINT "users_clinic_id_fkey"
    FOREIGN KEY ("clinic_id") REFERENCES "clinics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "patients" ADD CONSTRAINT "patients_clinic_id_fkey"
    FOREIGN KEY ("clinic_id") REFERENCES "clinics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_clinic_id_fkey"
    FOREIGN KEY ("clinic_id") REFERENCES "clinics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "appointments" DROP CONSTRAINT "appointments_patient_id_fkey";
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_patient_id_clinic_id_fkey"
    FOREIGN KEY ("patient_id", "clinic_id") REFERENCES "patients"("id", "clinic_id") ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
