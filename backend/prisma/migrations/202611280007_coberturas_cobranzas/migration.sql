BEGIN;

-- CreateTable
CREATE TABLE "patient_coverages" (
    "id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "type" VARCHAR(20) NOT NULL,
    "provider" VARCHAR(160),
    "plan" VARCHAR(160),
    "member_number" VARCHAR(100),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "patient_coverages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "billing_movements" (
    "id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "type" VARCHAR(20) NOT NULL,
    "amount_minor" INTEGER NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'ARS',
    "description" VARCHAR(500) NOT NULL,
    "operation_id" UUID NOT NULL,
    "fingerprint" VARCHAR(64) NOT NULL,
    "reverses_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "billing_movements_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "patient_coverages_patient_id_created_at_id_idx" ON "patient_coverages"("patient_id", "created_at", "id");

-- CreateIndex
CREATE UNIQUE INDEX "billing_movements_reverses_id_key" ON "billing_movements"("reverses_id");

-- CreateIndex
CREATE INDEX "billing_movements_patient_id_created_at_id_idx" ON "billing_movements"("patient_id", "created_at", "id");

-- CreateIndex
CREATE UNIQUE INDEX "billing_movements_patient_id_operation_id_key" ON "billing_movements"("patient_id", "operation_id");

-- AddForeignKey
ALTER TABLE "patient_coverages" ADD CONSTRAINT "patient_coverages_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billing_movements" ADD CONSTRAINT "billing_movements_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billing_movements" ADD CONSTRAINT "billing_movements_reverses_id_fkey" FOREIGN KEY ("reverses_id") REFERENCES "billing_movements"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "patient_coverages" ADD CONSTRAINT "patient_coverages_type_check"
  CHECK (("type" = 'private' AND "provider" IS NULL AND "plan" IS NULL AND "member_number" IS NULL)
    OR ("type" = 'insurance' AND "provider" IS NOT NULL AND "plan" IS NOT NULL AND "member_number" IS NOT NULL));

ALTER TABLE "billing_movements" ADD CONSTRAINT "billing_movements_type_check"
  CHECK ("currency" = 'ARS' AND (
    ("type" = 'charge' AND "amount_minor" > 0 AND "reverses_id" IS NULL)
    OR ("type" = 'payment' AND "amount_minor" < 0 AND "reverses_id" IS NULL)
    OR ("type" = 'reversal' AND "amount_minor" <> 0 AND "reverses_id" IS NOT NULL)));

COMMIT;
