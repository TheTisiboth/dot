-- CreateTable
CREATE TABLE "QuizQuestion" (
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
    "signal" BOOLEAN NOT NULL
);
