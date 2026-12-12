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
    "skip" BOOLEAN NOT NULL DEFAULT false
);
INSERT INTO "new_QuizQuestion" ("answer", "answerImage", "difficulty", "explanation", "id", "image", "modes", "question", "ref", "signal", "sourceTitle", "sourceUrl", "wrong") SELECT "answer", "answerImage", "difficulty", "explanation", "id", "image", "modes", "question", "ref", "signal", "sourceTitle", "sourceUrl", "wrong" FROM "QuizQuestion";
DROP TABLE "QuizQuestion";
ALTER TABLE "new_QuizQuestion" RENAME TO "QuizQuestion";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
