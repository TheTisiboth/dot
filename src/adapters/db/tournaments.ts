import { type Tournament, type TournamentDetails } from '#tournament/domain/tournament'
import { type TournamentStore } from '#tournament/ports'
import { type Database } from './database'
import { type Tournament as Row, type TournamentPlayer as PlayerRow } from './generated/client'

const withPeople = { include: { players: { orderBy: { id: 'asc' } }, applicants: { select: { id: true, name: true, username: true }, orderBy: { name: 'asc' } } } } as const

const toPlayer = ({ tournamentId: _, ...player }: PlayerRow) => player

const toTournament = ({ id, status, postId, livePost, pinned, remindedFor, version, players, applicants, ...details }: Row & { players: PlayerRow[]; applicants: Tournament['applicants'] }): Tournament => ({
  id, details: { ...details, applicantIds: applicants.map(applicant => applicant.id) }, applicants, status, postId, livePost, pinned, remindedFor, version, players: players.map(toPlayer)
})

/** The details' own columns, and the applicants to link. */
const toRow = ({ applicantIds, ...columns }: TournamentDetails) => ({ columns, applicants: applicantIds.map(id => ({ id })) })

/** The Tournament and TournamentPlayer tables, kept without expiry (DOT-012). */
export const tournamentRows = (database: Database): TournamentStore => ({
  all: async () => (await database.tournament.findMany({ ...withPeople, orderBy: [{ startDate: 'asc' }, { id: 'asc' }] })).map(toTournament),

  async find(id) {
    const row = await database.tournament.findUnique({ ...withPeople, where: { id } })
    return row ? toTournament(row) : undefined
  },

  members: async () => await database.panelMember.findMany({ select: { id: true, telegramId: true, name: true }, orderBy: { name: 'asc' } }),

  async add(details) {
    const { columns, applicants } = toRow(details)
    return (await database.tournament.create({ data: { ...columns, applicants: { connect: applicants } } })).id
  },

  async update(id, baseVersion, details, captainIds) {
    const { columns, applicants } = toRow(details)
    return await database.$transaction(async tx => {
      const { count } = await tx.tournament.updateMany({ where: { id, version: baseVersion }, data: { ...columns, version: baseVersion + 1 } })
      if (count === 0) return false
      await tx.tournament.update({ where: { id }, data: { applicants: { set: applicants } } })
      if (captainIds) {
        await tx.tournamentPlayer.updateMany({ where: { tournamentId: id }, data: { captain: false } })
        await tx.tournamentPlayer.updateMany({ where: { tournamentId: id, id: { in: captainIds } }, data: { captain: true } })
      }
      return true
    })
  },

  async setStatus(id, status) {
    await database.tournament.update({ where: { id }, data: { status } })
  },

  async setPost(id, postId, livePost) {
    await database.tournament.update({ where: { id }, data: { postId, livePost } })
  },

  async setPinned(id, pinned) {
    await database.tournament.update({ where: { id }, data: { pinned } })
  },

  async setRemindedFor(id, remindedFor) {
    await database.tournament.update({ where: { id }, data: { remindedFor } })
  },

  // The foreign key cascades to its players
  async remove(id) {
    await database.tournament.delete({ where: { id } })
  },

  async lastMatching(telegramId) {
    const latest = await database.tournamentPlayer.findFirst({ where: { telegramId, matching: { not: null } }, orderBy: { id: 'desc' } })
    return latest?.matching ?? null
  },

  async answer(tournamentId, { telegramId, name }, answer) {
    await database.$transaction([
      database.tournamentPlayer.upsert({
        where: { tournamentId_telegramId: { tournamentId, telegramId } },
        create: { tournamentId, telegramId, name, ...answer },
        update: { name, ...answer, ...(answer.availability !== 'in' && { captain: false }) }
      }),
      database.tournamentPlayer.updateMany({ where: { telegramId, matching: null }, data: { matching: answer.matching } })
    ])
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
