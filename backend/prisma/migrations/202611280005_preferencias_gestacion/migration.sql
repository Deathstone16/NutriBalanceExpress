BEGIN;

-- CreateTable
CREATE TABLE "clinic_settings" (
    "clinic_id" UUID NOT NULL,
    "time_zone" VARCHAR(100) NOT NULL DEFAULT 'America/Argentina/Buenos_Aires',
    "address" VARCHAR(300),
    "online_room_url" VARCHAR(2000),
    "modalities" TEXT[] DEFAULT ARRAY['in_person', 'online']::TEXT[],
    "default_duration_minutes" INTEGER NOT NULL DEFAULT 30,
    "weekly_slots" JSONB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "clinic_settings_pkey" PRIMARY KEY ("clinic_id")
);

-- CreateTable
CREATE TABLE "professional_profiles" (
    "user_id" UUID NOT NULL,
    "specialty" VARCHAR(120),
    "registrations" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "photo_url" VARCHAR(2000),
    "version" INTEGER NOT NULL DEFAULT 1,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "professional_profiles_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "module_preferences" (
    "clinic_id" UUID NOT NULL,
    "modulo" VARCHAR(40) NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "module_preferences_pkey" PRIMARY KEY ("clinic_id","modulo")
);

-- CreateTable
CREATE TABLE "gestational_episodes" (
    "id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "reference_date" DATE,
    "closed_at" DATE,
    "version" INTEGER NOT NULL DEFAULT 1,
    "historial" JSONB NOT NULL DEFAULT '[]',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gestational_episodes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gestational_controls" (
    "id" UUID NOT NULL,
    "episode_id" UUID NOT NULL,
    "measurement_id" UUID NOT NULL,
    "original_data" JSONB NOT NULL,
    "results" JSONB NOT NULL DEFAULT '[]',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gestational_controls_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "gestational_episodes_patient_id_created_at_id_idx" ON "gestational_episodes"("patient_id", "created_at", "id");

-- CreateIndex
CREATE UNIQUE INDEX "gestational_episodes_id_patient_id_key" ON "gestational_episodes"("id", "patient_id");

-- CreateIndex
CREATE UNIQUE INDEX "gestational_controls_measurement_id_key" ON "gestational_controls"("measurement_id");

-- CreateIndex
CREATE INDEX "gestational_controls_episode_id_created_at_id_idx" ON "gestational_controls"("episode_id", "created_at", "id");

-- CreateIndex
CREATE INDEX "patients_clinic_id_active_idx" ON "patients"("clinic_id", "active");

-- AddForeignKey
ALTER TABLE "clinic_settings" ADD CONSTRAINT "clinic_settings_clinic_id_fkey" FOREIGN KEY ("clinic_id") REFERENCES "clinics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "professional_profiles" ADD CONSTRAINT "professional_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "module_preferences" ADD CONSTRAINT "module_preferences_clinic_id_fkey" FOREIGN KEY ("clinic_id") REFERENCES "clinics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gestational_episodes" ADD CONSTRAINT "gestational_episodes_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gestational_controls" ADD CONSTRAINT "gestational_controls_episode_id_fkey" FOREIGN KEY ("episode_id") REFERENCES "gestational_episodes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gestational_controls" ADD CONSTRAINT "gestational_controls_measurement_id_fkey" FOREIGN KEY ("measurement_id") REFERENCES "measurements"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE UNIQUE INDEX "gestational_episodes_one_open_per_patient"
  ON "gestational_episodes" ("patient_id") WHERE "closed_at" IS NULL;

COMMIT;
