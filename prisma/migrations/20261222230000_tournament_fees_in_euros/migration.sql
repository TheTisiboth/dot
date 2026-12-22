-- Fees become numbers, in euros. One that is not a plain amount, like "1400 PLN" or "1.200", moves to the notes, so none is lost.
-- A REAL column turns text that is a number into one, and keeps any other as text
ALTER TABLE "Tournament" RENAME COLUMN "teamFee" TO "teamFeeText";
ALTER TABLE "Tournament" ADD COLUMN "teamFee" REAL;
UPDATE "Tournament" SET "teamFee" = trim(replace(replace(replace("teamFeeText", '€', ''), 'EUR', ''), ',', '.')) WHERE "teamFeeText" NOT GLOB '*[.,][0-9][0-9][0-9]*';
UPDATE "Tournament" SET "notes" = CASE WHEN "notes" IS NULL THEN '' ELSE "notes" || char(10) END || 'Team fee: ' || "teamFeeText" WHERE typeof("teamFee") <> 'real' AND trim("teamFeeText") <> '';
UPDATE "Tournament" SET "teamFee" = NULL WHERE typeof("teamFee") <> 'real';
ALTER TABLE "Tournament" DROP COLUMN "teamFeeText";

ALTER TABLE "Tournament" RENAME COLUMN "playerFee" TO "playerFeeText";
ALTER TABLE "Tournament" ADD COLUMN "playerFee" REAL;
UPDATE "Tournament" SET "playerFee" = trim(replace(replace(replace("playerFeeText", '€', ''), 'EUR', ''), ',', '.')) WHERE "playerFeeText" NOT GLOB '*[.,][0-9][0-9][0-9]*';
UPDATE "Tournament" SET "notes" = CASE WHEN "notes" IS NULL THEN '' ELSE "notes" || char(10) END || 'Player fee: ' || "playerFeeText" WHERE typeof("playerFee") <> 'real' AND trim("playerFeeText") <> '';
UPDATE "Tournament" SET "playerFee" = NULL WHERE typeof("playerFee") <> 'real';
ALTER TABLE "Tournament" DROP COLUMN "playerFeeText";
