-- CreateTable
CREATE TABLE "QuizPost" (
    "chatId" TEXT NOT NULL,
    "threadId" INTEGER,
    "messageId" INTEGER NOT NULL,
    "questionId" TEXT NOT NULL,
    "postedAt" DATETIME NOT NULL,
    "answeredAt" DATETIME,

    PRIMARY KEY ("chatId", "messageId")
);

-- CreateIndex
CREATE INDEX "QuizPost_chatId_postedAt_idx" ON "QuizPost"("chatId", "postedAt");
