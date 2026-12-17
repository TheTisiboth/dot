-- CreateTable
CREATE TABLE "_PanelMemberToTournament" (
    "A" INTEGER NOT NULL,
    "B" INTEGER NOT NULL,
    CONSTRAINT "_PanelMemberToTournament_A_fkey" FOREIGN KEY ("A") REFERENCES "PanelMember" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "_PanelMemberToTournament_B_fkey" FOREIGN KEY ("B") REFERENCES "Tournament" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Tournament" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "startDate" TEXT NOT NULL,
    "endDate" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "locationUrl" TEXT,
    "division" TEXT,
    "format" TEXT,
    "surface" TEXT,
    "level" TEXT,
    "teamFee" TEXT,
    "playerFee" TEXT,
    "applyBy" TEXT,
    "website" TEXT,
    "telegramGroup" TEXT,
    "timePlan" TEXT,
    "notes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'notApplied',
    "postId" INTEGER,
    "remindedFor" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1
);
INSERT INTO "new_Tournament" ("applyBy", "division", "endDate", "format", "id", "level", "location", "name", "notes", "playerFee", "postId", "remindedFor", "startDate", "status", "surface", "teamFee", "telegramGroup", "version", "website") SELECT "applyBy", "division", "endDate", "format", "id", "level", "location", "name", "notes", "playerFee", "postId", "remindedFor", "startDate", "status", "surface", "teamFee", "telegramGroup", "version", "website" FROM "Tournament";
-- Whoever was in charge stays in charge
INSERT INTO "_PanelMemberToTournament" ("A", "B") SELECT "applicantId", "id" FROM "Tournament";
DROP TABLE "Tournament";
ALTER TABLE "new_Tournament" RENAME TO "Tournament";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "_PanelMemberToTournament_AB_unique" ON "_PanelMemberToTournament"("A", "B");

-- CreateIndex
CREATE INDEX "_PanelMemberToTournament_B_index" ON "_PanelMemberToTournament"("B");

