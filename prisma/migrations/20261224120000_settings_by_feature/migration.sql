-- AlterTable
ALTER TABLE "TeamSetting" ADD COLUMN "trainingPostsEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "TeamSetting" ADD COLUMN "reminderEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "TeamSetting" ADD COLUMN "cancelNoticeEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "TeamSetting" ADD COLUMN "trainerRequestEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "TeamSetting" ADD COLUMN "breakFrom" TEXT;
ALTER TABLE "TeamSetting" ADD COLUMN "breakTo" TEXT;
ALTER TABLE "TeamSetting" ADD COLUMN "requestNoticesEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "TeamSetting" ADD COLUMN "tournamentPostsEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "TeamSetting" ADD COLUMN "deadlineReminderEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "TeamSetting" ADD COLUMN "deadlineReminderDays" INTEGER NOT NULL DEFAULT 7;
ALTER TABLE "TeamSetting" ADD COLUMN "tacticPostsEnabled" BOOLEAN NOT NULL DEFAULT true;

-- The one switch for the trainer chat becomes one per message
UPDATE "TeamSetting" SET
  "cancelNoticeEnabled" = "enableTrainerMessages",
  "trainerRequestEnabled" = "enableTrainerMessages",
  "requestNoticesEnabled" = "enableTrainerMessages";

-- AlterTable
ALTER TABLE "TeamSetting" DROP COLUMN "enableTrainerMessages";
