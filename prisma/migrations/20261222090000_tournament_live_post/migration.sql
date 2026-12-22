-- AlterTable
ALTER TABLE "Tournament" ADD COLUMN "livePost" BOOLEAN NOT NULL DEFAULT false;

-- The posts sent before become live: the bot rewrites those of the tournaments ahead at its next start
UPDATE "Tournament" SET "livePost" = true WHERE "postId" IS NOT NULL;
