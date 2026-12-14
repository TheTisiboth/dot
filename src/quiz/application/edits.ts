import { randomUUID } from 'node:crypto'
import { type Editor, type QuizChange, type QuizChangeRequest, type SubmittedChange, changedId } from '#quiz/domain/edits'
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
  /** Who hears that a request waits. Each may fail: the request waits on the panel all the same. */
  notices: RequestNotice[];
  /** Tells the operators a notice failed. */
  report: (text: string) => Promise<unknown>;
}

export interface RequestNotice {
  /** As the report names them. */
  to: string;
  send: (request: QuizChangeRequest) => Promise<unknown>;
}

/** The question's id once applied, the request's while it waits. */
type SubmitResult = { applied: string } | { requested: number } | { refused: string }

const REFUSALS = {
  stale: 'the question changed since it was opened',
  taken: 'a question already has this id',
  missing: 'there is no such question',
  closed: 'the request is no longer pending'
}

// Short, in the tag's alphabet [a-z0-9_]: it is hidden in the poll
const newQuestionId = () => `q_${randomUUID().slice(0, 8)}`

const afterOf = (change: QuizChange) => 'question' in change ? change.question : { archived: change.kind === 'archive' }

/** Quiz edits from the panel: a reviewer's apply at once; anyone else's become requests a reviewer approves or rejects. */
export const quizEdits = ({ store, record, notices, report }: EditsDeps) => {
  const audit = async (action: string, editor: Editor, change: QuizChange, before: unknown, now: Date) => {
    await record({ at: now, user: { telegramId: editor.telegramId, name: editor.name }, action: `${action} ${change.kind} ${changedId(change)}`, before, after: afterOf(change) })
  }

  const notify = async (request: QuizChangeRequest, { to, send }: RequestNotice) => {
    try {
      await send(request)
    } catch (error) {
      log.error(`Telling ${to} of quiz change request ${request.id}`, error)
      await report(`Quiz change request ${request.id} waits on the panel, but the bot could not tell ${to}.`)
        .catch((reportError: unknown) => { log.error('Reporting an untold quiz change request', reportError) })
    }
  }

  return {
    async submit(submitted: SubmittedChange, editor: Editor, now: Date): Promise<SubmitResult> {
      const change: QuizChange = submitted.kind === 'create' ? { kind: 'create', question: { ...submitted.question, id: newQuestionId() } } : submitted
      if (!editor.reviewer) {
        const request = await store.request(change, editor, now)
        await Promise.all(notices.map(notice => notify(request, notice)))
        return { requested: request.id }
      }
      const applied = await store.apply(change)
      if ('refused' in applied) return { refused: applied.refused === 'stale' ? `${REFUSALS.stale}: reload the page to edit it as it is now` : REFUSALS[applied.refused] }
      await audit('quizChange', editor, change, applied.before ?? null, now)
      return { applied: changedId(change) }
    },

    async approve(id: number, reviewer: Editor, now: Date): Promise<{ approved: true } | { refused: string }> {
      const result = await store.approve(id, reviewer, now)
      if ('refused' in result) return { refused: result.refused === 'closed' ? REFUSALS.closed : `${REFUSALS[result.refused]}, so the request was rejected` }
      if (result.request) await audit('quizRequestApproved', reviewer, result.request.change, result.before ?? null, now)
      return { approved: true }
    },

    async reject(id: number, reviewer: Editor, reason: string, now: Date): Promise<{ rejected: true } | { refused: string }> {
      return await store.reject(id, reviewer, reason, now) ? { rejected: true } : { refused: REFUSALS.closed }
    },

    /** The requests `viewer` may see, newest first: a reviewer all, anyone else their own. */
    async requests(viewer: Editor): Promise<QuizChangeRequest[]> {
      const requests = await store.requests()
      return viewer.reviewer ? requests : requests.filter(({ requester }) => requester.telegramId === viewer.telegramId)
    },

    stored: store.stored
  }
}

export type QuizEdits = ReturnType<typeof quizEdits>
