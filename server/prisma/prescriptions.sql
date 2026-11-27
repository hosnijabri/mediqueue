-- Additive only: two new tables for medications and prescriptions. Safe to run more than once.
CREATE TABLE IF NOT EXISTS "Medication" (
  "id" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "form" TEXT,
  "strength" TEXT,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdByUserId" UUID NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Medication_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "Medication_isActive_name_idx" ON "Medication"("isActive", "name");

CREATE TABLE IF NOT EXISTS "PrescriptionItem" (
  "id" UUID NOT NULL,
  "consultationId" UUID NOT NULL,
  "patientId" UUID NOT NULL,
  "authorUserId" UUID NOT NULL,
  "medicationId" UUID,
  "medicationName" TEXT NOT NULL,
  "dosage" TEXT,
  "frequency" TEXT,
  "duration" TEXT,
  "instructions" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deletedAt" TIMESTAMP(3),
  CONSTRAINT "PrescriptionItem_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PrescriptionItem_consultationId_fkey" FOREIGN KEY ("consultationId") REFERENCES "Consultation"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "PrescriptionItem_medicationId_fkey" FOREIGN KEY ("medicationId") REFERENCES "Medication"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "PrescriptionItem_consultationId_idx" ON "PrescriptionItem"("consultationId");
CREATE INDEX IF NOT EXISTS "PrescriptionItem_patientId_createdAt_idx" ON "PrescriptionItem"("patientId", "createdAt");

-- Free-text allergy list the doctors keep on the patient (used by the prescription safety check).
ALTER TABLE "Patient" ADD COLUMN IF NOT EXISTS "allergies" TEXT;
