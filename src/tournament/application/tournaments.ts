import { log } from '#shared/logger'
import { addedPost, isPast } from '#tournament/domain/templates'
import { type Answer, type ApplicationStatus, type TournamentDetails, headcount } from '#tournament/domain/tournament'
import { type TournamentStore } from '#tournament/ports'

interface Member { telegramId: string; name: string }

interface TournamentsDeps {
  store: TournamentStore;
  /** Records who changed what, for the audit log. */
  record: (change: { at: Date; user: Member; action: string; before: unknown; after: unknown }) => Promise<void>;
  /** Posts HTML in the tournament chat; none without one. */
  post: ((html: string) => Promise<unknown>) | undefined;
  /** Tells the operators a post failed. */
  report: (text: string) => Promise<unknown>;
  panelUrl: URL;
}

type Outcome = { id: number } | { refused: string }

/** Whether the team was told of a new tournament; `failed`: it is saved, but its post did not go out. */
type TeamTold = 'told' | 'notTold' | 'failed'

const MISSING = { refused: 'this tournament is no longer there' }
const NOBODY = { refused: 'whoever applies must have logged in to the panel once' }

/** The tournaments the team may play: any member adds and edits them, and answers whether they can play. */
export const tournaments = ({ store, record, post, report, panelUrl }: TournamentsDeps) => {
  const memberWith = async (id: number) => (await store.members()).find(member => member.id === id)

  /** Never throws: the tournament is stored already. */
  const tell = async (id: number, details: TournamentDetails, applicant: string): Promise<TeamTold> => {
    if (!post) return 'notTold'
    try {
      await post(addedPost(details, applicant, new URL(`/tournaments/${id}`, panelUrl)))
      return 'told'
    } catch (error) {
      log.error(`Telling the team of tournament ${id}`, error)
      await report(`The tournament "${details.name}" is on the panel, but the bot could not post it in the tournament chat.`)
        .catch((reportError: unknown) => { log.error('Reporting an untold tournament', reportError) })
      return 'failed'
    }
  }

  return {
    members: () => store.members(),

    all: async () => (await store.all()).map(tournament => ({ ...tournament, headcount: headcount(tournament.players) })),

    /** Posts it in the tournament chat if `tellTeam`, unless it is already past. */
    async add(details: TournamentDetails, tellTeam: boolean, user: Member, now: Date): Promise<{ id: number; teamTold: TeamTold } | { refused: string }> {
      const applicant = await memberWith(details.applicantId)
      if (!applicant) return NOBODY
      const id = await store.add(details)
      await record({ at: now, user, action: 'addTournament', before: undefined, after: { id, ...details } })
      return { id, teamTold: tellTeam && !isPast(details, now) ? await tell(id, details, applicant.name) : 'notTold' }
    },

    async update(id: number, baseVersion: number, details: TournamentDetails, user: Member, now: Date): Promise<Outcome> {
      const tournament = await store.find(id)
      if (!tournament) return MISSING
      if (!await memberWith(details.applicantId)) return NOBODY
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
