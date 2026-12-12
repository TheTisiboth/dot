import { type Editor, type QuizChange, type QuizChangeRequest, changedId } from '#quiz/domain/edits'
import { type QuizChangeStore } from '#quiz/ports'
import { log } from '#shared/logger'

/** One applied change, for the audit log: who, which, the question before and after. */
interface AppliedChange {
  at: Date;
  user: { telegramId: string; name: string };
  action: string;
  before: unknown;
  after: unknown;
}

interface EditsDeps {
  store: QuizChangeStore;
  /** Records each applied change. */
  record: (change: AppliedChange) => Promise<void>;
  /** Tells the owner a request waits; may fail (the owner never started the bot in private). */
  notifyOwner: (request: QuizChangeRequest) => Promise<void>;
}

type SubmitResult = { applied: true } | { requested: number } | { refused: string }

const REFUSALS = {
  stale: 'the question changed since it was opened',
  taken: 'a question already has this id',
  missing: 'there is no such question',
  closed: 'the request is no longer pending'
}

const afterOf = (change: QuizChange) => change.kind === 'archive' ? { archived: true } : change.question

/** Quiz edits from the panel: the owner's apply at once; an admin's become requests the owner approves or rejects. */
export const quizEdits = ({ store, record, notifyOwner }: EditsDeps) => {
  const audit = async (action: string, editor: Editor, change: QuizChange, before: unknown, now: Date) => {
    await record({ at: now, user: { telegramId: editor.telegramId, name: editor.name }, action: `${action} ${change.kind} ${changedId(change)}`, before, after: afterOf(change) })
  }

  return {
    async submit(change: QuizChange, editor: Editor, now: Date): Promise<SubmitResult> {
      if (!editor.owner) {
        const request = await store.request(change, editor, now)
        await notifyOwner(request).catch((error: unknown) => { log.error(`Telling the owner of quiz change request ${request.id}`, error) })
        return { requested: request.id }
      }
      const applied = await store.apply(change)
      if ('refused' in applied) return { refused: REFUSALS[applied.refused] }
      await audit('quizChange', editor, change, applied.before ?? null, now)
      return { applied: true }
    },

    async approve(id: number, owner: Editor, now: Date): Promise<{ approved: true } | { refused: string }> {
      const result = await store.approve(id, owner, now)
      if ('refused' in result) return { refused: result.refused === 'closed' ? REFUSALS.closed : `${REFUSALS[result.refused]}, so the request was rejected` }
      if (result.request) await audit('quizRequestApproved', owner, result.request.change, result.before ?? null, now)
      return { approved: true }
    },

    async reject(id: number, owner: Editor, reason: string, now: Date): Promise<{ rejected: true } | { refused: string }> {
      return await store.reject(id, owner, reason, now) ? { rejected: true } : { refused: REFUSALS.closed }
    },

    requests: store.requests,
    stored: store.stored
  }
}

export type QuizEdits = ReturnType<typeof quizEdits>
