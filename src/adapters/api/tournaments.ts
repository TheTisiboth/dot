import { readsOnly } from '#panel/application/permissions'
import { type Tournaments } from '#tournament/application/tournaments'
import { apiFor, readApiFor, refusal } from './procedures'

const readApi = readApiFor('usePanel')
const api = apiFor('usePanel')
const deleteApi = apiFor('deleteTournaments')

export interface TournamentDeps { tournaments: Tournaments }

const unlessRefused = async <Done extends { id: number }>(outcome: Promise<Done | { refused: string }>) => {
  const result = await outcome
  if ('refused' in result) throw refusal(result.refused)
  return result
}

export const tournamentProcedures = ({ tournaments }: TournamentDeps) => ({
  // No Telegram id leaves the bot, and a guest, from outside the team, gets no one's name (DOT-014)
  tournaments: readApi.tournaments.handler(async ({ context: { user } }) => (await tournaments.all()).map(tournament => ({
    ...tournament,
    applicant: readsOnly(user) ? null : tournament.applicant,
    players: readsOnly(user) ? [] : tournament.players.map(({ telegramId, ...player }) => ({ ...player, mine: telegramId === user.telegramId }))
  }))),

  tournamentMembers: readApi.tournamentMembers.handler(async ({ context: { user } }) =>
    readsOnly(user) ? [] : (await tournaments.members()).map(({ telegramId, ...member }) => ({ ...member, mine: telegramId === user.telegramId }))),

  addTournament: api.addTournament.handler(async ({ input: { details, tellTeam }, context: { user } }) => await unlessRefused(tournaments.add(details, tellTeam, user, new Date()))),

  updateTournament: api.updateTournament.handler(async ({ input: { id, baseVersion, details }, context: { user } }) => await unlessRefused(tournaments.update(id, baseVersion, details, user, new Date()))),

  setTournamentStatus: api.setTournamentStatus.handler(async ({ input: { id, status }, context: { user } }) => await unlessRefused(tournaments.setStatus(id, status, user, new Date()))),

  deleteTournament: deleteApi.deleteTournament.handler(async ({ input: { id }, context: { user } }) => await unlessRefused(tournaments.remove(id, user, new Date()))),

  setAvailability: api.setAvailability.handler(async ({ input: { id, ...answer }, context: { user } }) => await unlessRefused(tournaments.answer(id, answer, user))),

  addPickup: api.addPickup.handler(async ({ input: { id, ...pickup }, context: { user } }) => await unlessRefused(tournaments.addPickup(id, pickup, user, new Date()))),

  removePickup: api.removePickup.handler(async ({ input: { playerId }, context: { user } }) => await unlessRefused(tournaments.removePickup(playerId, user, new Date())))
})
