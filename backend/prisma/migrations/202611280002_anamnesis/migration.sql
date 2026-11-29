BEGIN;

ALTER TABLE "patients"
    ADD COLUMN "nutritional_diagnosis" TEXT,
    ADD COLUMN "pathologies" TEXT,
    ADD COLUMN "intolerances" TEXT,
    ADD COLUMN "food_recall_24h" TEXT,
    ADD COLUMN "clinical_version" INTEGER NOT NULL DEFAULT 1,
    ADD CONSTRAINT "patients_clinical_version_check" CHECK ("clinical_version" >= 1);

CREATE TABLE "family_history" (
    "id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "description" VARCHAR(500) NOT NULL,
    "relationship" VARCHAR(80),
    "archived_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "family_history_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "family_history_patient_id_fkey"
        FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "family_history_patient_id_archived_at_created_at_id_idx"
    ON "family_history"("patient_id", "archived_at", "created_at", "id");

COMMIT;
