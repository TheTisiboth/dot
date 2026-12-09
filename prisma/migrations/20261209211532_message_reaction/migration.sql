-- CreateTable
CREATE TABLE "MessageReaction" (
    "chatId" TEXT NOT NULL,
    "messageId" INTEGER NOT NULL,
    "actor" TEXT NOT NULL,
    "thumbsUp" BOOLEAN NOT NULL,

    PRIMARY KEY ("chatId", "messageId", "actor"),
    CONSTRAINT "MessageReaction_chatId_messageId_fkey" FOREIGN KEY ("chatId", "messageId") REFERENCES "TrainingMessage" ("chatId", "messageId") ON DELETE CASCADE ON UPDATE CASCADE
);
