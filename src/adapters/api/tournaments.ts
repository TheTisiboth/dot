import { readsOnly } from '#panel/application/permissions'
import { type Tournaments } from '#tournament/application/tournaments'
import { apiFor, readApiFor, unlessRefused } from '#adapters/api/procedures'

const readApi = readApiFor('usePanel')
const api = apiFor('usePanel')
const deleteApi = apiFor('deleteTournaments')

export interface TournamentDeps { tournaments: Tournaments }

export const tournamentProcedures = ({ tournaments }: TournamentDeps) => ({
  // No Telegram id leaves the bot, and a guest, from outside the team, gets no one's name (DOT-014)
  tournaments: readApi.tournaments.handler(async ({ context: { user } }) => (await tournaments.all()).map(tournament => ({
    ...tournament,
    applicants: readsOnly(user) ? [] : tournament.applicants,
    players: readsOnly(user) ? [] : tournament.players.map(({ telegramId, ...player }) => ({ ...player, mine: telegramId === user.telegramId }))
  }))),

  tournamentMembers: readApi.tournamentMembers.handler(async ({ context: { user } }) =>
    readsOnly(user) ? [] : (await tournaments.members()).map(({ telegramId, ...member }) => ({ ...member, mine: telegramId === user.telegramId }))),

  addTournament: api.addTournament.handler(async ({ input: { details, withAnswers }, context: { user } }) => unlessRefused(await tournaments.add(details, withAnswers, user, new Date()))),

  updateTournament: api.updateTournament.handler(async ({ input: { id, baseVersion, details, captainIds }, context: { user } }) => unlessRefused(await tournaments.update(id, baseVersion, details, captainIds, user, new Date()))),

  setTournamentStatus: api.setTournamentStatus.handler(async ({ input: { id, status }, context: { user } }) => unlessRefused(await tournaments.setStatus(id, status, user, new Date()))),

  deleteTournament: deleteApi.deleteTournament.handler(async ({ input: { id }, context: { user } }) => unlessRefused(await tournaments.remove(id, user, new Date()))),

  setAvailability: api.setAvailability.handler(async ({ input: { id, ...answer }, context: { user } }) => unlessRefused(await tournaments.answer(id, answer, user))),

  addPickup: api.addPickup.handler(async ({ input: { id, ...pickup }, context: { user } }) => unlessRefused(await tournaments.addPickup(id, pickup, user, new Date()))),

  removePickup: api.removePickup.handler(async ({ input: { playerId }, context: { user } }) => unlessRefused(await tournaments.removePickup(playerId, user, new Date())))
})
