import { readFileSync, readdirSync } from 'node:fs'
import { type Database, openDatabase } from '#adapters/db/database'

const MIGRATIONS = 'prisma/migrations'

const statements = readdirSync(MIGRATIONS, { withFileTypes: true })
  .filter(entry => entry.isDirectory())
  .map(entry => entry.name)
  .sort()
  .flatMap(name => readFileSync(`${MIGRATIONS}/${name}/migration.sql`, 'utf8').split(/;\s*$/m))
  .filter(statement => statement.replace(/^--.*$/gm, '').trim() !== '')

/** A fresh in-memory database with every migration applied, as `prisma migrate deploy` leaves a new one. */
export const migratedDatabase = async (): Promise<Database> => {
  const database = openDatabase(':memory:')
  for (const statement of statements) await database.$executeRawUnsafe(statement)
  return database
}
