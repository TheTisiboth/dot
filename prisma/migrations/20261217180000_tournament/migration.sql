-- CreateTable
CREATE TABLE "PanelMember" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "telegramId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "username" TEXT
);

-- CreateIndex
CREATE UNIQUE INDEX "PanelMember_telegramId_key" ON "PanelMember"("telegramId");

-- Whoever is logged in already: their username comes with their next login
INSERT INTO "PanelMember" ("telegramId", "name") SELECT "telegramId", MAX("name") FROM "Session" GROUP BY "telegramId";

-- CreateTable
CREATE TABLE "Tournament" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "startDate" TEXT NOT NULL,
    "endDate" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "division" TEXT,
    "format" TEXT,
    "surface" TEXT,
    "level" TEXT,
    "teamFee" TEXT,
    "playerFee" TEXT,
    "applyBy" TEXT,
    "website" TEXT,
    "telegramGroup" TEXT,
    "applicantId" INTEGER NOT NULL,
    "notes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'notApplied',
    "version" INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT "Tournament_applicantId_fkey" FOREIGN KEY ("applicantId") REFERENCES "PanelMember" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "TournamentPlayer" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "tournamentId" INTEGER NOT NULL,
    "telegramId" TEXT,
    "name" TEXT NOT NULL,
    "availability" TEXT NOT NULL,
    "matching" TEXT,
    "note" TEXT,
    "addedBy" TEXT,
    CONSTRAINT "TournamentPlayer_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "Tournament" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "TournamentPlayer_tournamentId_telegramId_key" ON "TournamentPlayer"("tournamentId", "telegramId");

