-- CreateTable
CREATE TABLE "TrainingAttendance" (
    "trainingAt" DATETIME NOT NULL PRIMARY KEY,
    "season" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "thumbsUp" INTEGER NOT NULL,
    "needed" INTEGER NOT NULL,
    "outcome" TEXT NOT NULL
);
