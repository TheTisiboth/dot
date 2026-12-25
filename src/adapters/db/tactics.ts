import { z } from 'zod'
import { type Tactic } from '#tactic/domain/tactic'
import { type TacticStore } from '#tactic/ports'
import { type Database } from '#adapters/db/database'
import { type Tactic as Row } from '#adapters/db/generated/client'

// The JSON columns, typed on the way out
const texts = z.array(z.string())
const columns = z.object({
  modes: z.array(z.enum(['indoor', 'outdoor'])),
  goals: texts,
  aliases: texts,
  roles: z.array(z.object({ name: z.string(), job: z.string() })),
  media: z.array(z.object({ file: z.string(), caption: z.string() })),
  links: z.array(z.object({ label: z.string(), url: z.string() }))
})

const toTactic = ({ id, version, postId, pinned, ...details }: Row): Tactic => ({ id, version, postId, pinned, details: { ...details, ...columns.parse(details) } })

/** The Tactic table, kept without expiry. */
export const tacticRows = (database: Database): TacticStore => ({
  all: async () => (await database.tactic.findMany({ orderBy: [{ title: 'asc' }, { id: 'asc' }] })).map(toTactic),

  async find(id) {
    const row = await database.tactic.findUnique({ where: { id } })
    return row ? toTactic(row) : undefined
  },

  add: async details => (await database.tactic.create({ data: details })).id,

  async update(id, baseVersion, details) {
    const { count } = await database.tactic.updateMany({ where: { id, version: baseVersion }, data: { ...details, version: baseVersion + 1 } })
    return count > 0
  },

  async setPost(id, postId) {
    await database.tactic.update({ where: { id }, data: { postId } })
  },

  async setPinned(id) {
    await database.tactic.update({ where: { id }, data: { pinned: true } })
  },

  async remove(id) {
    await database.tactic.delete({ where: { id } })
  }
})
