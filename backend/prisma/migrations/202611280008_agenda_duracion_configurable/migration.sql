BEGIN;

ALTER TABLE "appointments" DROP CONSTRAINT "appointments_duration_check";
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_duration_check"
  CHECK ("ends_at" - "starts_at" BETWEEN INTERVAL '5 minutes' AND INTERVAL '240 minutes'
    AND MOD(EXTRACT(EPOCH FROM ("ends_at" - "starts_at")), 60) = 0);

COMMIT;
