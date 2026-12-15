-- AlterTable
ALTER TABLE "QuizPost" ADD COLUMN "correct" INTEGER;
ALTER TABLE "QuizPost" ADD COLUMN "pollId" TEXT;
ALTER TABLE "QuizPost" ADD COLUMN "voters" INTEGER;

-- CreateIndex
CREATE UNIQUE INDEX "QuizPost_pollId_key" ON "QuizPost"("pollId");
