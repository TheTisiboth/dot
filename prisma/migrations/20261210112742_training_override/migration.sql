-- CreateTable
CREATE TABLE "TrainingOverride" (
    "trainingAt" DATETIME NOT NULL PRIMARY KEY,
    "cancelled" BOOLEAN NOT NULL,
    "startsAt" DATETIME,
    "locationName" TEXT,
    "locationUrl" TEXT
);
