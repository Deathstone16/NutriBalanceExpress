BEGIN;

-- CreateEnum
CREATE TYPE "ModalidadComercial" AS ENUM ('subscription', 'license');

-- AlterTable
ALTER TABLE "clinics" ADD COLUMN     "legacy_access" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "suspended_at" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "last_totp_step" INTEGER,
ADD COLUMN     "session_version" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "suspended_at" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "patients" ADD COLUMN     "active" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "consultations" ADD COLUMN     "private_note" TEXT,
ADD COLUMN     "private_note_updated_at" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "follow_up_goals" (
    "id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "description" VARCHAR(1000) NOT NULL,
    "visibility" TEXT NOT NULL DEFAULT 'private',
    "archived_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "follow_up_goals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "measurement_interpretations" (
    "patient_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "text" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "measurement_interpretations_pkey" PRIMARY KEY ("patient_id")
);

-- CreateTable
CREATE TABLE "audit_events" (
    "id" UUID NOT NULL,
    "actor_id" UUID NOT NULL,
    "clinic_id" UUID,
    "action" VARCHAR(80) NOT NULL,
    "resource" VARCHAR(80) NOT NULL,
    "resource_id" UUID,
    "reason" VARCHAR(500),
    "details" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "professional_invitations" (
    "id" UUID NOT NULL,
    "clinic_id" UUID NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "display_name" VARCHAR(100) NOT NULL,
    "token_hash" VARCHAR(64) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "accepted_at" TIMESTAMPTZ(3),
    "revoked_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "professional_invitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commercial_plans" (
    "id" UUID NOT NULL,
    "code" VARCHAR(60) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "patient_limit" INTEGER,
    "modules" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "commercial_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commercial_prices" (
    "id" UUID NOT NULL,
    "plan_id" UUID NOT NULL,
    "mode" "ModalidadComercial" NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "amount_minor" INTEGER NOT NULL,
    "interval_months" INTEGER,
    "term_days" INTEGER,
    "offer_key" VARCHAR(64) NOT NULL,
    "effective_at" TIMESTAMPTZ(3) NOT NULL,
    "published_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "commercial_prices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "licenses" (
    "id" UUID NOT NULL,
    "clinic_id" UUID NOT NULL,
    "plan_id" UUID NOT NULL,
    "price_id" UUID,
    "amount_minor" INTEGER,
    "currency" VARCHAR(3),
    "patient_limit" INTEGER,
    "modules" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "sale_reference" VARCHAR(160),
    "courtesy_reason" VARCHAR(500),
    "idempotency_key" VARCHAR(128) NOT NULL,
    "request_fingerprint" VARCHAR(64) NOT NULL,
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "ends_at" TIMESTAMPTZ(3),
    "revoked_at" TIMESTAMPTZ(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "licenses_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "follow_up_goals_patient_id_created_at_id_idx" ON "follow_up_goals"("patient_id", "created_at", "id");

-- CreateIndex
CREATE INDEX "audit_events_clinic_id_created_at_id_idx" ON "audit_events"("clinic_id", "created_at", "id");

-- CreateIndex
CREATE UNIQUE INDEX "professional_invitations_email_key" ON "professional_invitations"("email");

-- CreateIndex
CREATE UNIQUE INDEX "professional_invitations_token_hash_key" ON "professional_invitations"("token_hash");

-- CreateIndex
CREATE INDEX "professional_invitations_clinic_id_created_at_id_idx" ON "professional_invitations"("clinic_id", "created_at", "id");

-- CreateIndex
CREATE UNIQUE INDEX "commercial_plans_code_key" ON "commercial_plans"("code");

-- CreateIndex
CREATE INDEX "commercial_prices_plan_id_mode_currency_offer_key_effective_idx" ON "commercial_prices"("plan_id", "mode", "currency", "offer_key", "effective_at");

-- CreateIndex
CREATE UNIQUE INDEX "licenses_sale_reference_key" ON "licenses"("sale_reference");

-- CreateIndex
CREATE INDEX "licenses_clinic_id_starts_at_id_idx" ON "licenses"("clinic_id", "starts_at", "id");

-- CreateIndex
CREATE UNIQUE INDEX "licenses_clinic_id_idempotency_key_key" ON "licenses"("clinic_id", "idempotency_key");

-- AddForeignKey
ALTER TABLE "follow_up_goals" ADD CONSTRAINT "follow_up_goals_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "measurement_interpretations" ADD CONSTRAINT "measurement_interpretations_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "professional_invitations" ADD CONSTRAINT "professional_invitations_clinic_id_fkey" FOREIGN KEY ("clinic_id") REFERENCES "clinics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commercial_prices" ADD CONSTRAINT "commercial_prices_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "commercial_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "licenses" ADD CONSTRAINT "licenses_clinic_id_fkey" FOREIGN KEY ("clinic_id") REFERENCES "clinics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "licenses" ADD CONSTRAINT "licenses_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "commercial_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "licenses" ADD CONSTRAINT "licenses_price_id_fkey" FOREIGN KEY ("price_id") REFERENCES "commercial_prices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "follow_up_goals" ADD CONSTRAINT "follow_up_goals_visibility_check"
  CHECK ("visibility" IN ('private', 'shared'));
ALTER TABLE "measurement_interpretations" ADD CONSTRAINT "measurement_interpretations_version_check"
  CHECK ("version" >= 1);
ALTER TABLE "commercial_prices" ADD CONSTRAINT "commercial_prices_offer_check"
  CHECK ("amount_minor" >= 0 AND (
    ("mode" = 'subscription' AND "interval_months" IS NOT NULL AND "interval_months" > 0 AND "term_days" IS NULL)
    OR ("mode" = 'license' AND "interval_months" IS NULL AND ("term_days" IS NULL OR "term_days" > 0))
  ));
CREATE UNIQUE INDEX "commercial_prices_published_revision_unique"
  ON "commercial_prices" ("plan_id", "mode", "currency", "offer_key", "effective_at")
  WHERE "published_at" IS NOT NULL;
ALTER TABLE "licenses" ADD CONSTRAINT "licenses_validity_check"
  CHECK ("ends_at" IS NULL OR "ends_at" > "starts_at");

INSERT INTO "commercial_plans" ("id", "code", "name", "patient_limit", "modules")
VALUES
  ('00000000-0000-4000-8000-000000000101', 'inicial', 'Inicial', 5, ARRAY[]::text[]),
  ('00000000-0000-4000-8000-000000000102', 'consultorio', 'Consultorio', 35, ARRAY['portal', 'mediciones', 'laboratorios', 'gestacion']),
  ('00000000-0000-4000-8000-000000000103', 'clinica-pro', 'Clínica Pro', NULL, ARRAY['portal', 'mediciones', 'laboratorios', 'gestacion', 'diario', 'cobranzas']);

COMMIT;

