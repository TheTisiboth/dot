-- AlterTable
ALTER TABLE "TrainingOverride" ADD COLUMN "changedBy" TEXT;

-- Backfill from the audit log: whoever made the panel's last change to the training, if the override is still that change. A change from Telegram was never recorded
UPDATE "TrainingOverride" SET "changedBy" = (
    SELECT CASE WHEN "action" = CASE WHEN "TrainingOverride"."cancelled" THEN 'cancelTraining' ELSE 'moveTraining' END THEN "name" END
    FROM "AuditEntry"
    WHERE "action" IN ('cancelTraining', 'moveTraining', 'undoOverride')
        AND julianday(json_extract("before", '$.scheduledAt')) = julianday("TrainingOverride"."trainingAt")
    ORDER BY "at" DESC, "id" DESC
    LIMIT 1
);
