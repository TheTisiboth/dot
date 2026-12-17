import { type Answer, type ApplicationStatus, type TournamentDetails, headcount } from '#tournament/domain/tournament'
import { type TournamentStore } from '#tournament/ports'

interface Member { telegramId: string; name: string }

interface TournamentsDeps {
  store: TournamentStore;
  /** Records who changed what, for the audit log. */
  record: (change: { at: Date; user: Member; action: string; before: unknown; after: unknown }) => Promise<void>;
}

type Outcome = { id: number } | { refused: string }

const MISSING = { refused: 'this tournament is no longer there' }
const NOBODY = { refused: 'whoever applies must have logged in to the panel once' }

/** The tournaments the team may play: any member adds and edits them, and answers whether they can play. */
export const tournaments = ({ store, record }: TournamentsDeps) => {
  const isMember = async (id: number) => (await store.members()).some(member => member.id === id)
  return {
    members: () => store.members(),

    all: async () => (await store.all()).map(tournament => ({ ...tournament, headcount: headcount(tournament.players) })),

    async add(details: TournamentDetails, user: Member, now: Date): Promise<Outcome> {
      if (!await isMember(details.applicantId)) return NOBODY
      const id = await store.add(details)
      await record({ at: now, user, action: 'addTournament', before: undefined, after: { id, ...details } })
      return { id }
    },

    async update(id: number, baseVersion: number, details: TournamentDetails, user: Member, now: Date): Promise<Outcome> {
      const tournament = await store.find(id)
      if (!tournament) return MISSING
      if (!await isMember(details.applicantId)) return NOBODY
      if (!await store.update(id, baseVersion, details)) return { refused: 'someone edited this tournament since you opened it: reload the page to edit it as it is now' }
      await record({ at: now, user, action: 'updateTournament', before: { id, ...tournament.details }, after: { id, ...details } })
      return { id }
    },

    async setStatus(id: number, status: ApplicationStatus, user: Member, now: Date): Promise<Outcome> {
      const tournament = await store.find(id)
      if (!tournament) return MISSING
      await store.setStatus(id, status)
      await record({ at: now, user, action: 'setTournamentStatus', before: { id, status: tournament.status }, after: { id, status } })
      return { id }
    },

    async remove(id: number, user: Member, now: Date): Promise<Outcome> {
      const tournament = await store.find(id)
      if (!tournament) return MISSING
      await store.remove(id)
      // Not its players: their answers go with it (DOT-012)
      await record({ at: now, user, action: 'deleteTournament', before: { id, status: tournament.status, ...tournament.details }, after: undefined })
      return { id }
    },

    /** A member's own answer, not audited: it is theirs alone to change. */
    async answer(id: number, answer: Answer, member: Member): Promise<Outcome> {
      if (!await store.find(id)) return MISSING
      await store.answer(id, member, answer)
      return { id }
    },

    async addPickup(id: number, pickup: Answer & { name: string }, user: Member, now: Date): Promise<Outcome> {
      if (!await store.find(id)) return MISSING
      await store.addPickup(id, { ...pickup, addedBy: user.name })
      await record({ at: now, user, action: 'addPickup', before: undefined, after: { tournamentId: id, name: pickup.name } })
      return { id }
    },

    async removePickup(playerId: number, user: Member, now: Date): Promise<Outcome> {
      const pickup = await store.removePickup(playerId)
      if (!pickup) return { refused: 'this player is no longer on the list' }
      const { tournamentId, name } = pickup
      await record({ at: now, user, action: 'removePickup', before: { tournamentId, name }, after: undefined })
      return { id: tournamentId }
    }
  }
}

export type Tournaments = ReturnType<typeof tournaments>
