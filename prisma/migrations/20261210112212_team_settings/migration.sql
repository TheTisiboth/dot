-- CreateTable
CREATE TABLE "SeasonSetting" (
    "season" TEXT NOT NULL PRIMARY KEY,
    "startMonth" INTEGER NOT NULL,
    "startDay" INTEGER NOT NULL,
    "locationName" TEXT NOT NULL,
    "locationUrl" TEXT,
    "practices" JSONB NOT NULL,
    "minAttendance" INTEGER NOT NULL,
    "keyRequestEnabled" BOOLEAN NOT NULL,
    "throwingMinutesBefore" INTEGER NOT NULL
);

-- CreateTable
CREATE TABLE "TeamSetting" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT DEFAULT 1,
    "reminderHoursBefore" REAL NOT NULL,
    "cancelHoursBefore" REAL NOT NULL,
    "enableTrainerMessages" BOOLEAN NOT NULL,
    "llmEnabled" BOOLEAN NOT NULL,
    "rulesQuizEnabled" BOOLEAN NOT NULL,
    "rulesAnswerDelayMinutes" INTEGER NOT NULL,
    "rulesSignalsEveryOther" BOOLEAN NOT NULL
);
