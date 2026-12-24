-- AlterTable
ALTER TABLE "TeamSetting" ADD COLUMN "trainingPostsEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "TeamSetting" ADD COLUMN "reminderEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "TeamSetting" ADD COLUMN "cancelNoticeEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "TeamSetting" ADD COLUMN "trainerRequestEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "TeamSetting" ADD COLUMN "breakFrom" TEXT;
ALTER TABLE "TeamSetting" ADD COLUMN "breakTo" TEXT;
ALTER TABLE "TeamSetting" ADD COLUMN "rulesQuizMode" TEXT NOT NULL DEFAULT 'indoor';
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

-- The quiz took its rules from the season: it starts with the current one's
WITH "starts" AS (
  SELECT
    MAX(CASE WHEN "season" = 'winter' THEN "startMonth" * 100 + "startDay" END) AS "winter",
    MAX(CASE WHEN "season" = 'summer' THEN "startMonth" * 100 + "startDay" END) AS "summer",
    CAST(strftime('%m%d', 'now') AS INTEGER) AS "today"
  FROM "SeasonSetting"
), "current" AS (
  SELECT "season" FROM "SeasonSetting", "starts"
  WHERE "season" = CASE
    WHEN ("today" >= "winter") = ("today" >= "summer") THEN CASE WHEN "winter" > "summer" THEN 'winter' ELSE 'summer' END
    WHEN "today" >= "winter" THEN 'winter'
    ELSE 'summer'
  END
)
UPDATE "TeamSetting" SET
  "rulesQuizMode" = (SELECT CASE "season" WHEN 'winter' THEN 'indoor' ELSE 'outdoor' END FROM "current")
WHERE EXISTS (SELECT 1 FROM "current");

-- AlterTable
ALTER TABLE "TeamSetting" DROP COLUMN "enableTrainerMessages";
