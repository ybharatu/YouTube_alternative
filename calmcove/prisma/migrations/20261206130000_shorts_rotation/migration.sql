-- Rotating start position for the Shorts view.
ALTER TABLE "UserSettings" ADD COLUMN "shortsRotation" INTEGER NOT NULL DEFAULT 0;
