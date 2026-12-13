-- CreateTable
CREATE TABLE "QuizFlag" (
    "questionId" TEXT NOT NULL,
    "telegramId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "flaggedAt" DATETIME NOT NULL,

    PRIMARY KEY ("questionId", "telegramId")
);
