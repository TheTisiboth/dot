import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3'
import { PrismaClient } from '#adapters/db/generated/client'
import { type ChatTarget } from '#shared/chat'

export type Database = PrismaClient

/** The SQLite database at `url` (`file:<path>`, or `:memory:` in tests), opened on its first query. */
export const openDatabase = (url: string): Database => new PrismaClient({ adapter: new PrismaBetterSqlite3({ url }) })

/** Throws when the database cannot be opened or read. */
export const pingDatabase = async (database: Database): Promise<void> => {
  await database.$queryRaw`SELECT 1`
}

/** The rows of one chat, or of one of its forum topics. */
export const inChat = ({ chatId, threadId }: ChatTarget) => ({ chatId, threadId: threadId ?? null })
