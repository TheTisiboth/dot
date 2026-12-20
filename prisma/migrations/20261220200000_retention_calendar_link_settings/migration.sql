-- AlterTable
ALTER TABLE "TeamSetting" ADD COLUMN "trainingPurgeEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "TeamSetting" ADD COLUMN "trainingRetentionDays" INTEGER NOT NULL DEFAULT 365;
ALTER TABLE "TeamSetting" ADD COLUMN "sharedCalendarLink" TEXT;
