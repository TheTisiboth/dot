import { type Tournament } from '#tournament/domain/tournament'
import { type TournamentStore } from '#tournament/ports'
import { type Database } from './database'
import { type Tournament as Row, type TournamentPlayer as PlayerRow } from './generated/client'

const withPeople = { include: { players: { orderBy: { id: 'asc' } }, applicant: { select: { name: true, username: true } } } } as const

const toPlayer = ({ tournamentId: _, ...player }: PlayerRow) => player

const toTournament = ({ id, status, postId, remindedFor, version, players, applicant, ...details }: Row & { players: PlayerRow[]; applicant: Tournament['applicant'] }) => ({ id, details, applicant, status, postId, remindedFor, version, players: players.map(toPlayer) })

/** The Tournament and TournamentPlayer tables, kept without expiry (DOT-012). */
export const tournamentRows = (database: Database): TournamentStore => ({
  all: async () => (await database.tournament.findMany({ ...withPeople, orderBy: [{ startDate: 'asc' }, { id: 'asc' }] })).map(toTournament),

  async find(id) {
    const row = await database.tournament.findUnique({ ...withPeople, where: { id } })
    return row ? toTournament(row) : undefined
  },

  members: async () => await database.panelMember.findMany({ select: { id: true, telegramId: true, name: true }, orderBy: { name: 'asc' } }),

  add: async details => (await database.tournament.create({ data: details })).id,

  async update(id, baseVersion, details) {
    const { count } = await database.tournament.updateMany({ where: { id, version: baseVersion }, data: { ...details, version: baseVersion + 1 } })
    return count === 1
  },

  async setStatus(id, status) {
    await database.tournament.update({ where: { id }, data: { status } })
  },

  async setPostId(id, postId) {
    await database.tournament.update({ where: { id }, data: { postId } })
  },

  async setRemindedFor(id, remindedFor) {
    await database.tournament.update({ where: { id }, data: { remindedFor } })
  },

  // The foreign key cascades to its players
  async remove(id) {
    await database.tournament.delete({ where: { id } })
  },

  async answer(tournamentId, { telegramId, name }, answer) {
    await database.tournamentPlayer.upsert({
      where: { tournamentId_telegramId: { tournamentId, telegramId } },
      create: { tournamentId, telegramId, name, ...answer },
      update: { name, ...answer }
    })
  },

  async addPickup(tournamentId, pickup) {
    await database.tournamentPlayer.create({ data: { tournamentId, ...pickup } })
  },

  async removePickup(id) {
    const pickup = await database.tournamentPlayer.findFirst({ where: { id, telegramId: null } })
    if (pickup) await database.tournamentPlayer.deleteMany({ where: { id } })
    return pickup ?? undefined
  }
})
