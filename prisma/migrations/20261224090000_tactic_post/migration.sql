-- AlterTable
ALTER TABLE "Tactic" ADD COLUMN "postId" INTEGER;

-- AlterTable
ALTER TABLE "Tactic" ADD COLUMN "pinned" BOOLEAN NOT NULL DEFAULT false;
