-- Technique of a work in English (the French one stays in "medium").
-- Additive and safe to run twice.
ALTER TABLE "Artwork" ADD COLUMN IF NOT EXISTS "mediumEn" TEXT NOT NULL DEFAULT '';
