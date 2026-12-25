import { type Database } from '#adapters/db/database'
import { type AuditLog } from '#panel/ports'

// Dates become ISO strings, as JSON stores them
const asJson = (value: unknown) => value === undefined ? undefined : JSON.parse(JSON.stringify(value)) as unknown as object

export const auditLog = (database: Database): AuditLog => async ({ at, user, action, before, after }) => {
  await database.auditEntry.create({ data: { at, telegramId: user.telegramId, name: user.name, action, before: asJson(before), after: asJson(after) } })
}
