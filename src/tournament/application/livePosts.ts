import { log } from '#shared/logger'
import { ANSWERS, deletedPost, livePost } from '#tournament/domain/templates'
import { type Availability, type Tournament, isPast, isToPin } from '#tournament/domain/tournament'
import { type LivePost, type TournamentChat, type TournamentStore } from '#tournament/ports'

// Telegram allows a bot 20 messages a minute in a group: this leaves room for its other posts
export const REWRITE_INTERVAL_MS = 4_000

export const livePostOf = (tournament: Tournament): LivePost => {
  const total = (availability: Availability) => tournament.players.filter(player => player.availability === availability).length
  return { tournamentId: tournament.id, html: livePost(tournament), totals: { in: total('in'), maybe: total('maybe'), out: total('out') } }
}

/** The label of an answer's button, with how many gave it. */
export const answerLabel = (availability: Availability, total: number): string => `${ANSWERS[availability]} ${total}`

interface LivePostsDeps {
  store: Pick<TournamentStore, 'all' | 'find' | 'setPinned'>;
  chat: Pick<TournamentChat, 'editLive' | 'pin' | 'unpin'> | undefined;
}

/** Keeps the live posts as the database is. Each is rewritten from what is stored when its turn comes, so changes made while it waits go out together. */
export const livePosts = ({ store, chat }: LivePostsDeps) => {
  /** The tournaments whose post is to rewrite, in order; with the tournament itself when it was deleted. */
  const waiting = new Map<number, Tournament | undefined>()
  let rewriting = false

  /** Never throws: the change itself is stored, and the next one rewrites the post again. */
  const rewrite = async (id: number, deleted: Tournament | undefined): Promise<void> => {
    try {
      const tournament = deleted ?? await store.find(id)
      if (!chat || !tournament?.livePost || tournament.postId === null) return
      try {
        await chat.editLive(tournament.postId, deleted ? { tournamentId: id, html: deletedPost(deleted), totals: undefined } : livePostOf(tournament))
      } finally {
        await new Promise(resolve => { setTimeout(resolve, REWRITE_INTERVAL_MS).unref() })
      }
    } catch (error) {
      log.error(`Rewriting the live post of tournament ${id}`, error)
    }
  }

  const rewriteWaiting = async (): Promise<void> => {
    if (rewriting) return
    rewriting = true
    // Also goes over those added meanwhile
    for (const [id, deleted] of waiting) {
      waiting.delete(id)
      await rewrite(id, deleted)
    }
    rewriting = false
  }

  const changed = (id: number, deleted?: Tournament): void => {
    waiting.set(id, deleted)
    void rewriteWaiting()
  }

  /** Pins or unpins it when it is not as it should. Resolves to false when that failed; the daily check tries again. */
  const keepPinned = async (tournament: Tournament, now: Date): Promise<boolean> => {
    const { id, postId, pinned } = tournament
    const toPin = isToPin(tournament, now)
    if (!chat || postId === null || toPin === pinned) return true
    try {
      await (toPin ? chat.pin(postId) : chat.unpin(postId))
      await store.setPinned(id, toPin)
      return true
    } catch (error) {
      log.error(`${toPin ? 'Pinning' : 'Unpinning'} the live post of tournament ${id}`, error)
      return false
    }
  }

  const unpinDeleted = async ({ id, postId, pinned }: Tournament): Promise<void> => {
    if (chat && pinned && postId !== null) await chat.unpin(postId).catch((error: unknown) => { log.error(`Unpinning the live post of tournament ${id}, deleted`, error) })
  }

  /** At startup and daily: pins those ahead, unpins those over. Never throws. */
  const checkPins = async (now: Date): Promise<void> => {
    try {
      for (const tournament of await store.all()) await keepPinned(tournament, now)
    } catch (error) {
      log.error('Looking for live posts to pin or unpin - the next day catches up', error)
    }
  }

  const pin = async (id: number, now: Date): Promise<boolean> => {
    try {
      const tournament = await store.find(id)
      return !tournament || await keepPinned(tournament, now)
    } catch (error) {
      log.error(`Reading tournament ${id} to pin its post`, error)
      return false
    }
  }

  return {
    checkPins,

    /** Pins its live post, or unpins it once the team does not play. Never throws; false when that failed. */
    pin,

    /** In this order: a rewrite sent along with the unpinning can leave the post shown as pinned in Telegram's apps. Never throws. */
    async pinnedThenChanged(id: number, now: Date): Promise<void> {
      await pin(id, now)
      changed(id)
    },

    /** Rewrites its live post, if it has one: at once, or after those before it. */
    changed: (id: number) => { changed(id) },

    /** Never throws. */
    async deleted(tournament: Tournament): Promise<void> {
      await unpinDeleted(tournament)
      changed(tournament.id, tournament)
    },

    /** At startup: a change stored just before the bot stopped may not be in its post. Never throws. */
    async catchUp(now: Date): Promise<void> {
      await checkPins(now)
      try {
        for (const { id, details, livePost } of await store.all()) if (livePost && !isPast(details, now)) changed(id)
      } catch (error) {
        log.error('Looking for live posts to rewrite - the next change of each rewrites it', error)
      }
    }
  }
}
