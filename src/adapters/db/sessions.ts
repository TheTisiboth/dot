import { randomBytes } from 'node:crypto'
import { type Database } from '#adapters/db/database'
import { type SessionStore } from '#panel/ports'

// 256 bits: a session id cannot be guessed
const SESSION_ID_BYTES = 32

export const sessions = (database: Database): SessionStore => ({
  async create({ username = null, ...session }, now) {
    const { telegramId, name } = session
    const id = randomBytes(SESSION_ID_BYTES).toString('base64url')
    await database.$transaction([
      database.session.deleteMany({ where: { expiresAt: { lte: now } } }),
      database.session.create({ data: { id, ...session } }),
      database.panelMember.upsert({ where: { telegramId }, create: { telegramId, name, username }, update: { name, username } })
    ])
    return id
  },

  async find(id) {
    const row = await database.session.findUnique({ where: { id }, select: { telegramId: true, name: true, picture: true, expiresAt: true } })
    return row ? { ...row, picture: row.picture ?? undefined } : undefined
  },

  async delete(id) {
    await database.session.deleteMany({ where: { id } })
  }
})
