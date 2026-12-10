-- CreateTable
CREATE TABLE "TrainingMessage" (
    "chatId" TEXT NOT NULL,
    "threadId" INTEGER,
    "messageId" INTEGER NOT NULL,
    "trainingAt" DATETIME NOT NULL,
    "post" TEXT NOT NULL,
    "sentAt" DATETIME NOT NULL,

    PRIMARY KEY ("chatId", "messageId")
);

-- CreateIndex
CREATE INDEX "TrainingMessage_chatId_trainingAt_idx" ON "TrainingMessage"("chatId", "trainingAt");
