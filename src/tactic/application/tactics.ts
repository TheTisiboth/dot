import { log } from '#shared/logger'
import { DAY_MS } from '#shared/time'
import { type TacticDetails, addedPost, filesOf, tacticCard } from '#tactic/domain/tactic'
import { type TacticFiles, type TacticStore } from '#tactic/ports'

interface Member { telegramId: string; name: string }

interface TacticsDeps {
  store: TacticStore;
  files: Pick<TacticFiles, 'have' | 'removeUnused'>;
  /** Records who changed what, for the audit log. */
  record: (change: { at: Date; user: Member; action: string; before: unknown; after: unknown }) => Promise<void>;
  /** Posts HTML in the team chat, with the card of its link. */
  post: (html: string) => Promise<unknown>;
  /** Tells the operators a post failed. */
  report: (text: string) => Promise<unknown>;
  panelUrl: URL;
}

type Outcome = { id: number } | { refused: string }

/** Whether the team was told of a new tactic; `failed`: it is saved, but its post did not go out. */
type TeamTold = 'told' | 'failed'

const MISSING = { refused: 'this tactic is no longer there' }
const FILE_GONE = { refused: 'a picture or video is no longer there: remove it and upload it again' }
// Uploaded, but its form is not saved yet
const UNSAVED_KEPT_MS = DAY_MS

/** The team's tactic library: any member adds and edits them. */
export const tactics = ({ store, files, record, post, report, panelUrl }: TacticsDeps) => {
  /** Never throws: the tactic is stored already. */
  const tell = async (id: number, details: TacticDetails): Promise<TeamTold> => {
    try {
      await post(addedPost(details, new URL(`/tactics/${id}`, panelUrl)))
      return 'told'
    } catch (error) {
      log.error(`Telling the team of tactic ${id}`, error)
      await report(`The tactic "${details.title}" is on the panel, but the bot could not post it in the team chat.`).catch((failure: unknown) => { log.error('Reporting a tactic post that failed', failure) })
      return 'failed'
    }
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

    /** Posts it in the team chat. */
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
      return { id }
    },

    async remove(id: number, user: Member, now: Date): Promise<Outcome> {
      const tactic = await store.find(id)
      if (!tactic) return MISSING
      await store.remove(id)
      await record({ at: now, user, action: 'deleteTactic', before: { id, ...tactic.details }, after: undefined })
      return { id }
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
