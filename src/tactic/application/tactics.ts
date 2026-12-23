import { log } from '#shared/logger'
import { DAY_MS } from '#shared/time'
import { type TacticDetails, filesOf, tacticCard } from '#tactic/domain/tactic'
import { type TacticFiles, type TacticStore } from '#tactic/ports'

interface Member { telegramId: string; name: string }

interface TacticsDeps {
  store: TacticStore;
  files: Pick<TacticFiles, 'have' | 'removeUnused'>;
  /** Records who changed what, for the audit log. */
  record: (change: { at: Date; user: Member; action: string; before: unknown; after: unknown }) => Promise<void>;
}

type Outcome = { id: number } | { refused: string }

const MISSING = { refused: 'this tactic is no longer there' }
const FILE_GONE = { refused: 'a picture or video is no longer there: remove it and upload it again' }
// Uploaded, but its form is not saved yet
const UNSAVED_KEPT_MS = DAY_MS

/** The team's tactic library: any member adds and edits them. */
export const tactics = ({ store, files, record }: TacticsDeps) => ({
  all: store.all,

  /** What a link to its page shows; undefined if there is no such tactic. */
  async card(id: number) {
    const tactic = await store.find(id)
    return tactic && tacticCard(tactic.details)
  },

  async add(details: TacticDetails, user: Member, now: Date): Promise<Outcome> {
    if (!await files.have(filesOf(details))) return FILE_GONE
    const id = await store.add(details)
    await record({ at: now, user, action: 'addTactic', before: undefined, after: { id, ...details } })
    return { id }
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
})

export type Tactics = ReturnType<typeof tactics>
