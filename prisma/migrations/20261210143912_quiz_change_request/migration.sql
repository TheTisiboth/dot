-- CreateTable
CREATE TABLE "QuizChangeRequest" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "kind" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "payload" JSONB,
    "baseVersion" INTEGER,
    "requesterId" TEXT NOT NULL,
    "requesterName" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "reviewerId" TEXT,
    "reason" TEXT,
    "createdAt" DATETIME NOT NULL,
    "reviewedAt" DATETIME
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_QuizQuestion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "difficulty" TEXT NOT NULL,
    "modes" JSONB NOT NULL,
    "ref" TEXT,
    "question" TEXT NOT NULL,
    "answer" TEXT NOT NULL,
    "wrong" JSONB NOT NULL,
    "explanation" TEXT,
    "image" TEXT,
    "answerImage" TEXT,
    "sourceTitle" TEXT NOT NULL,
    "sourceUrl" TEXT NOT NULL,
    "signal" BOOLEAN NOT NULL,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 1
);
INSERT INTO "new_QuizQuestion" ("answer", "answerImage", "difficulty", "explanation", "id", "image", "modes", "question", "ref", "signal", "sourceTitle", "sourceUrl", "wrong") SELECT "answer", "answerImage", "difficulty", "explanation", "id", "image", "modes", "question", "ref", "signal", "sourceTitle", "sourceUrl", "wrong" FROM "QuizQuestion";
DROP TABLE "QuizQuestion";
ALTER TABLE "new_QuizQuestion" RENAME TO "QuizQuestion";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "QuizChangeRequest_status_idx" ON "QuizChangeRequest"("status");
