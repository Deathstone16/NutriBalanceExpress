BEGIN;

CREATE UNIQUE INDEX "consultations_id_patient_id_key" ON "consultations"("id", "patient_id");

CREATE TABLE "measurements" (
    "id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "consultation_id" UUID,
    "recorded_at" TIMESTAMPTZ(3) NOT NULL,
    "weight_kg" DECIMAL(5,2),
    "height_cm" DECIMAL(5,2),
    "waist_cm" DECIMAL(5,2),
    "body_fat_pct" DECIMAL(5,2),
    "muscle_mass_pct" DECIMAL(5,2),
    "visceral_fat_level" DECIMAL(6,2),
    "visceral_fat_scale" VARCHAR(80),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "measurements_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "measurements_patient_id_fkey"
        FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "measurements_consultation_id_patient_id_fkey"
        FOREIGN KEY ("consultation_id", "patient_id") REFERENCES "consultations"("id", "patient_id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "measurements_values_check" CHECK (
        ("weight_kg" IS NOT NULL OR "height_cm" IS NOT NULL OR "waist_cm" IS NOT NULL
         OR "body_fat_pct" IS NOT NULL OR "muscle_mass_pct" IS NOT NULL OR "visceral_fat_level" IS NOT NULL)
        AND ("weight_kg" IS NULL OR ("weight_kg" > 0 AND "weight_kg" <= 500))
        AND ("height_cm" IS NULL OR ("height_cm" > 0 AND "height_cm" <= 250))
        AND ("waist_cm" IS NULL OR ("waist_cm" > 0 AND "waist_cm" <= 300))
        AND ("body_fat_pct" IS NULL OR "body_fat_pct" BETWEEN 0 AND 100)
        AND ("muscle_mass_pct" IS NULL OR "muscle_mass_pct" BETWEEN 0 AND 100)
        AND ("visceral_fat_level" IS NULL OR "visceral_fat_level" BETWEEN 0 AND 9999.99)
        AND ("visceral_fat_scale" IS NULL OR "visceral_fat_level" IS NOT NULL)
    )
);

CREATE UNIQUE INDEX "measurements_consultation_id_patient_id_key" ON "measurements"("consultation_id", "patient_id");
CREATE INDEX "measurements_patient_id_recorded_at_id_idx" ON "measurements"("patient_id", "recorded_at", "id");

COMMIT;
