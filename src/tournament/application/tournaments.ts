import type { TeamSettings } from '#config/env'
import { log } from '#shared/logger'
import { addedPost, deadlineReminder, tournamentCard, tournamentEvent } from '#tournament/domain/templates'
import { type Answer, type ApplicationStatus, type Availability, type Tournament, type TournamentDetails, dayMovedToPast, deadlineToRemind, headcount, isDeadlineNear, isOff, isPast } from '#tournament/domain/tournament'
import { type TournamentChat, type TournamentStore } from '#tournament/ports'
import { livePostOf, livePosts } from '#tournament/application/livePosts'

interface Member { telegramId: string; name: string }

interface TournamentsDeps {
  store: TournamentStore;
  /** Records who changed what, for the audit log. */
  record: (change: { at: Date; user: Member; action: string; before: unknown; after: unknown }) => Promise<void>;
  chat: TournamentChat | undefined;
  settings: () => TeamSettings['tournaments'];
  /** Tells the operators a post failed. */
  report: (text: string) => Promise<unknown>;
  panelUrl: URL;
}

type Outcome = { id: number } | { refused: string }

/** Whether the team was told of a new tournament; `failed`: it is saved, but its post did not go out. */
type TeamTold = 'told' | 'notTold' | 'failed'

const MISSING = { refused: 'this tournament is no longer there' }
const PAST_DAY = {
  startDate: { refused: 'the first day must not be in the past' },
  endDate: { refused: 'the last day must not be in the past' }
}
const NOBODY = { refused: 'whoever applies must have logged in to the panel once' }

/** The tournaments the team may play: any member adds and edits them, and answers whether they can play. */
export const tournaments = ({ store, record, chat, settings, report, panelUrl }: TournamentsDeps) => {
  const posts = livePosts({ store, chat })
  const pageOf = (id: number) => new URL(`/tournaments/${id}`, panelUrl)

  const tellOperators = async (text: string) => {
    await report(text).catch((error: unknown) => { log.error('Reporting a tournament post that failed', error) })
  }

  /** Who they are, by name; undefined when one of them is no member. */
  const membersWith = async (ids: readonly number[]): Promise<Array<{ name: string }> | undefined> => {
    const members = await store.members()
    return ids.every(id => members.some(member => member.id === id)) ? members.filter(({ id }) => ids.includes(id)) : undefined
  }

  /** Never throws: the tournament is stored already. */
  const tell = async (id: number, details: TournamentDetails, applicants: Array<{ name: string }>, withAnswers: boolean, now: Date): Promise<TeamTold> => {
    if (!chat || !settings().postsEnabled) return 'notTold'
    try {
      const tournament = withAnswers ? await store.find(id) : undefined
      const postId = tournament ? await chat.postLive(livePostOf(tournament)) : await chat.post(addedPost(details, applicants, pageOf(id)))
      // The team is told: without it, the reminder is only not a reply, and the post stays as it is
      await store.setPost(id, postId, tournament !== undefined).catch((error: unknown) => { log.error(`Keeping the post of tournament ${id}`, error) })
      if (!await posts.pin(id, now)) await tellOperators(`The bot posted "${details.name}" in the tournament chat but could not pin it: it needs the right to pin messages there. It tries again each day.`)
      return 'told'
    } catch (error) {
      log.error(`Telling the team of tournament ${id}`, error)
      await tellOperators(`The tournament "${details.name}" is on the panel, but the bot could not post it in the tournament chat.`)
      return 'failed'
    }
  }

  /** Never throws: the other tournaments have their reminder too. */
  const remind = async (tournament: Tournament, applyBy: string, { post }: TournamentChat, now: Date): Promise<void> => {
    const { id, postId, details: { name } } = tournament
    try {
      // shortcut: the id holds in one chat, keep the chat with it if TOURNAMENT_CHAT_ID ever changes
      await post(deadlineReminder(tournament, applyBy, pageOf(id), now), postId ?? undefined)
      await store.setRemindedFor(id, applyBy)
    } catch (error) {
      log.error(`Reminding the team of the deadline of tournament ${id}`, error)
      await tellOperators(`The bot could not remind the tournament chat to apply for "${name}" by ${applyBy}. It tries again each day until then.`)
    }
  }

  return {
    members: () => store.members(),

    all: async () => (await store.all()).map(tournament => ({ ...tournament, headcount: headcount(tournament.players) })),

    /** What a link to its page shows; undefined if there is no such tournament. */
    async card(id: number) {
      const tournament = await store.find(id)
      return tournament && tournamentCard(tournament.details)
    },

    /** Those the shared calendar holds, past ones included: all but the ones the team does not play. */
    events: async () => (await store.all()).filter(({ status }) => !isOff(status)).map(({ id, details }) => tournamentEvent(id, details, pageOf(id))),

    /** Refused with a first day in the past. Posts it in the tournament chat: as a live post if `withAnswers`, else for information only. */
    async add(details: TournamentDetails, withAnswers: boolean, user: Member, now: Date): Promise<{ id: number; teamTold: TeamTold } | { refused: string }> {
      const pastDay = dayMovedToPast(details, undefined, now)
      if (pastDay) return PAST_DAY[pastDay]
      const applicants = await membersWith(details.applicantIds)
      if (!applicants) return NOBODY
      const id = await store.add(details)
      await record({ at: now, user, action: 'addTournament', before: undefined, after: { id, ...details } })
      // Its own post just said it, or the team knew already
      if (settings().postsEnabled && details.applyBy !== null && isDeadlineNear(details.applyBy, settings().reminderDaysBefore, now)) await store.setRemindedFor(id, details.applyBy)
      return { id, teamTold: await tell(id, details, applicants, withAnswers, now) }
    },

    async update(id: number, baseVersion: number, details: TournamentDetails, captainIds: number[] | undefined, user: Member, now: Date): Promise<Outcome> {
      const tournament = await store.find(id)
      if (!tournament) return MISSING
      const pastDay = dayMovedToPast(details, tournament.details, now)
      if (pastDay) return PAST_DAY[pastDay]
      if (!await membersWith(details.applicantIds)) return NOBODY
      const captains = captainIds && tournament.players.filter(({ id: playerId, telegramId }) => captainIds.includes(playerId) && telegramId !== null).map(player => player.id)
      if (!await store.update(id, baseVersion, details, captains)) return { refused: 'someone edited this tournament since you opened it: reload the page to edit it as it is now' }
      await record({ at: now, user, action: 'updateTournament', before: { id, ...tournament.details, captainIds: tournament.players.filter(({ captain }) => captain).map(player => player.id) }, after: { id, ...details, captainIds: captains } })
      void posts.pinnedThenChanged(id, now)
      return { id }
    },

    async setStatus(id: number, status: ApplicationStatus, user: Member, now: Date): Promise<Outcome> {
      const tournament = await store.find(id)
      if (!tournament) return MISSING
      await store.setStatus(id, status)
      await record({ at: now, user, action: 'setTournamentStatus', before: { id, status: tournament.status }, after: { id, status } })
      void posts.pinnedThenChanged(id, now)
      return { id }
    },

    async remove(id: number, user: Member, now: Date): Promise<Outcome> {
      const tournament = await store.find(id)
      if (!tournament) return MISSING
      await store.remove(id)
      void posts.deleted(tournament)
      // Not its players: their answers go with it (DOT-012)
      await record({ at: now, user, action: 'deleteTournament', before: { id, status: tournament.status, ...tournament.details }, after: undefined })
      return { id }
    },

    /** A member's own answer, not audited: it is theirs alone to change. */
    async answer(id: number, answer: Answer, member: Member): Promise<Outcome> {
      if (!await store.find(id)) return MISSING
      await store.answer(id, member, answer)
      posts.changed(id)
      return { id }
    },

    /** The answer someone tapped under the live post: it keeps their note, and what they play as, from another tournament if need be. */
    async answerFromChat(id: number, availability: Availability, member: Member, now: Date): Promise<{ name: string; url: URL; matching: Answer['matching'] } | { refused: string }> {
      const tournament = await store.find(id)
      if (!tournament) return MISSING
      if (isPast(tournament.details, now)) return { refused: 'this tournament is over' }
      const before = tournament.players.find(({ telegramId }) => telegramId === member.telegramId)
      const matching = before?.matching ?? await store.lastMatching(member.telegramId)
      await store.answer(id, member, { availability, matching, note: before?.note ?? null })
      posts.changed(id)
      return { name: tournament.details.name, url: pageOf(id), matching }
    },

    catchUpLivePosts: posts.catchUp,

    checkPins: posts.checkPins,

    async addPickup(id: number, pickup: Answer & { name: string }, user: Member, now: Date): Promise<Outcome> {
      if (!await store.find(id)) return MISSING
      await store.addPickup(id, { ...pickup, addedBy: user.name })
      await record({ at: now, user, action: 'addPickup', before: undefined, after: { tournamentId: id, name: pickup.name } })
      posts.changed(id)
      return { id }
    },

    async removePickup(playerId: number, user: Member, now: Date): Promise<Outcome> {
      const pickup = await store.removePickup(playerId)
      if (!pickup) return { refused: 'this player is no longer on the list' }
      const { tournamentId, name } = pickup
      await record({ at: now, user, action: 'removePickup', before: { tournamentId, name }, after: undefined })
      posts.changed(tournamentId)
      return { id: tournamentId }
    },

    /** The daily check: one reminder per deadline, as many days ahead as the settings say or as soon after as the bot runs. Never throws. */
    async remindOfDeadlines(now: Date): Promise<void> {
      const { postsEnabled, deadlineReminderEnabled, reminderDaysBefore } = settings()
      if (!chat || !postsEnabled || !deadlineReminderEnabled) return
      try {
        for (const tournament of await store.all()) {
          const applyBy = deadlineToRemind(tournament, reminderDaysBefore, now)
          if (applyBy !== undefined) await remind(tournament, applyBy, chat, now)
        }
      } catch (error) {
        log.error('Looking for tournament deadlines - the next day catches up', error)
      }
    }
  }
}

export type Tournaments = ReturnType<typeof tournaments>
