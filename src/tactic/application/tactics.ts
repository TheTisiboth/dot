import type { TeamSettings } from '#config/env'
import { log } from '#shared/logger'
import { DAY_MS } from '#shared/time'
import { type Tactic, type TacticDetails, addedPost, deletedPost, filesOf, tacticCard } from '#tactic/domain/tactic'
import { type TacticChat, type TacticFiles, type TacticStore } from '#tactic/ports'

interface Member { telegramId: string; name: string }

interface TacticsDeps {
  store: TacticStore;
  files: Pick<TacticFiles, 'have' | 'removeUnused'>;
  /** Records who changed what, for the audit log. */
  record: (change: { at: Date; user: Member; action: string; before: unknown; after: unknown }) => Promise<void>;
  /** None: the team is told of no tactic. */
  chat: TacticChat | undefined;
  settings: () => TeamSettings['tactics'];
  /** Tells the operators a post failed. */
  report: (text: string) => Promise<unknown>;
  panelUrl: URL;
}

type Outcome = { id: number } | { refused: string }

/** Whether the team was told of a new tactic; `notTold`: there is no topic for it, or the posts are off; `failed`: it is saved, but its post did not go out. */
type TeamTold = 'told' | 'notTold' | 'failed'

const MISSING = { refused: 'this tactic is no longer there' }
const FILE_GONE = { refused: 'a picture or video is no longer there: remove it and upload it again' }
// Uploaded, but its form is not saved yet
const UNSAVED_KEPT_MS = DAY_MS
const PIN_RIGHT = 'it needs the right to pin messages there. It tries again each day.'
// Telegram allows a bot 20 messages a minute in a group: this leaves room for its other posts
export const POST_INTERVAL_MS = 4_000

/** The team's tactic library: any member adds and edits them. */
export const tactics = ({ store, files, record, chat, settings, report, panelUrl }: TacticsDeps) => {
  const postFor = (id: number, details: TacticDetails) => addedPost(details, new URL(`/tactics/${id}`, panelUrl))

  /** Never throws: the tactic is stored already. */
  const tellOperators = async (text: string): Promise<void> => {
    await report(text).catch((error: unknown) => { log.error('Reporting a tactic post that failed', error) })
  }

  /** Posts it unless it was, then pins it. Never throws: the daily check tries again. */
  const show = async ({ id, details, postId }: Pick<Tactic, 'id' | 'details' | 'postId'>, { post, pin }: TacticChat): Promise<'shown' | 'notPosted' | 'notPinned'> => {
    let shownAs = postId
    try {
      if (shownAs === null) {
        shownAs = await post(postFor(id, details))
        await store.setPost(id, shownAs)
      }
      await pin(shownAs)
      await store.setPinned(id)
      return 'shown'
    } catch (error) {
      log.error(`Posting and pinning tactic ${id}`, error)
      return shownAs === null ? 'notPosted' : 'notPinned'
    }
  }

  const tell = async (id: number, details: TacticDetails): Promise<TeamTold> => {
    if (!chat) return 'notTold'
    if (!settings().postsEnabled) {
      // Nothing left to pin: the daily check would post it once the posts are back on
      await store.setPinned(id).catch((error: unknown) => { log.error(`Marking tactic ${id} as not to post`, error) })
      return 'notTold'
    }
    const shown = await show({ id, details, postId: null }, chat)
    if (shown === 'notPosted') await tellOperators(`The tactic "${details.title}" is on the panel, but the bot could not post it in the tactic topic. It tries again each day.`)
    if (shown === 'notPinned') await tellOperators(`The bot posted the tactic "${details.title}" but could not pin it: ${PIN_RIGHT}`)
    return shown === 'notPosted' ? 'failed' : 'told'
  }

  return {
    all: store.all,

    /** Whether a tactic has it as its cover, which anyone may see: the card of its link shows it. */
    isCover: async (file: string) => (await store.all()).some(({ details }) => details.cover === file),

    /** What a link to its page shows; undefined if there is no such tactic. */
    async card(id: number) {
      const tactic = await store.find(id)
      return tactic && tacticCard(tactic.details)
    },

    /** Posts it in the tactic topic and pins it there. */
    async add(details: TacticDetails, user: Member, now: Date): Promise<{ id: number; teamTold: TeamTold } | { refused: string }> {
      if (!await files.have(filesOf(details))) return FILE_GONE
      const id = await store.add(details)
      await record({ at: now, user, action: 'addTactic', before: undefined, after: { id, ...details } })
      return { id, teamTold: await tell(id, details) }
    },

    async update(id: number, baseVersion: number, details: TacticDetails, user: Member, now: Date): Promise<Outcome> {
      const tactic = await store.find(id)
      if (!tactic) return MISSING
      if (!await files.have(filesOf(details))) return FILE_GONE
      if (!await store.update(id, baseVersion, details)) return { refused: 'someone edited this tactic since you opened it: reload the page to edit it as it is now' }
      await record({ at: now, user, action: 'updateTactic', before: { id, ...tactic.details }, after: { id, ...details } })
      if (chat && tactic.postId !== null && details.title !== tactic.details.title) {
        await chat.edit(tactic.postId, postFor(id, details)).catch((error: unknown) => { log.error(`Renaming the post of tactic ${id}`, error) })
      }
      return { id }
    },

    /** Unpins its post, which then says it is deleted. */
    async remove(id: number, user: Member, now: Date): Promise<Outcome> {
      const tactic = await store.find(id)
      if (!tactic) return MISSING
      await store.remove(id)
      await record({ at: now, user, action: 'deleteTactic', before: { id, ...tactic.details }, after: undefined })
      const { postId, pinned, details } = tactic
      if (chat && postId !== null) {
        // In this order: an edit sent along with the unpinning can leave the post shown as pinned in Telegram's apps
        if (pinned) await chat.unpin(postId).catch((error: unknown) => { log.error(`Unpinning the post of tactic ${id}, deleted`, error) })
        await chat.edit(postId, deletedPost(details)).catch((error: unknown) => { log.error(`Rewriting the post of tactic ${id}, deleted`, error) })
      }
      return { id }
    },

    /** Daily: posts and pins, oldest first, those that are not: added before the topic was set, or whose post failed. Never throws. */
    async showMissing(): Promise<void> {
      if (!chat || !settings().postsEnabled) return
      try {
        let unpinned = 0
        for (const { id } of (await store.all()).filter(({ pinned }) => !pinned).sort((a, b) => a.id - b.id)) {
          // Read again when its turn comes: it may be deleted, or posted, by then
          const tactic = await store.find(id)
          if (!tactic || tactic.pinned) continue
          const shown = await show(tactic, chat)
          if (shown === 'notPosted') {
            await tellOperators(`The bot could not post the tactic "${tactic.details.title}" in the tactic topic, nor those after it. It tries again each day.`)
            return
          }
          if (shown === 'notPinned') unpinned++
          await new Promise(resolve => { setTimeout(resolve, POST_INTERVAL_MS).unref() })
        }
        if (unpinned > 0) await tellOperators(`Tactics posted but not pinned: ${unpinned}. The bot could not pin them: ${PIN_RIGHT}`)
      } catch (error) {
        log.error('Posting the tactics the team was not told of - the next run catches up', error)
      }
    },

    /** Deletes the uploads no tactic shows: replaced, of a deleted tactic, or of a form never saved. Never throws. */
    async removeUnusedFiles(now: Date): Promise<void> {
      try {
        const used = (await store.all()).flatMap(({ details }) => filesOf(details))
        const removed = await files.removeUnused(used, new Date(now.getTime() - UNSAVED_KEPT_MS))
        if (removed > 0) log.bot(`🧹 Tactic files no longer used, deleted: ${removed}`)
      } catch (error) {
        log.error('Deleting unused tactic files - the next run catches up', error)
      }
    }
  }
}

export type Tactics = ReturnType<typeof tactics>
