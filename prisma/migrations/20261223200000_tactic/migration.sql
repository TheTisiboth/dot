-- CreateTable
CREATE TABLE "Tactic" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "title" TEXT NOT NULL,
    "side" TEXT NOT NULL,
    "modes" JSONB NOT NULL,
    "summary" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "cover" TEXT,
    "goals" JSONB NOT NULL,
    "roles" JSONB NOT NULL,
    "aliases" JSONB NOT NULL,
    "media" JSONB NOT NULL,
    "links" JSONB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1
);
