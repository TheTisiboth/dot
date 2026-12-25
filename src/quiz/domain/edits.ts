import { type BankQuestion } from '#quiz/domain/question'

/** A question as the bank stores it: archived questions stay, for the history; the version names each state. */
export interface StoredQuestion extends BankQuestion {
  archived: boolean;
  version: number;
}

/** A change to the bank: made on `baseVersion`, so a change to a question edited since is stale. */
export type QuizChange =
  | { kind: 'create'; question: BankQuestion }
  | { kind: 'update'; question: BankQuestion; baseVersion: number }
  | { kind: 'archive' | 'unarchive'; id: string; baseVersion: number }

/** A change as its editor submits it: a new question has no id yet. */
export type SubmittedChange = { kind: 'create'; question: Omit<BankQuestion, 'id'> } | Exclude<QuizChange, { kind: 'create' }>

/** Who edits: a reviewer's changes apply at once, anyone else's wait for a reviewer. */
export interface Editor {
  telegramId: string;
  name: string;
  reviewer: boolean;
}

/** What a field loses and gains: lists, as the wrong options and the modes hold several texts. */
interface FieldChange {
  /** Named as in the edit form. */
  field: string;
  removed: string[];
  added: string[];
}

/** What approving a request would do to the question as it is now. */
export interface ChangeEffect {
  /** The question changed since the request: approving would only reject it. */
  stale: boolean;
  /** Every field of a new question; none for an archive or unarchive. */
  changes: FieldChange[];
}

type ChangeStatus = 'pending' | 'approved' | 'rejected'

export interface QuizChangeRequest {
  id: number;
  change: QuizChange;
  questionId: string;
  /** The question's text: an archive or unarchive change holds only its id. */
  question: string;
  /** While it is pending only: a reviewed request no longer compares with the question. */
  effect?: ChangeEffect;
  requester: { telegramId: string; name: string };
  status: ChangeStatus;
  reason?: string;
  createdAt: Date;
  reviewedAt?: Date;
}

export const changedId = (change: QuizChange): string => 'question' in change ? change.question.id : change.id

const given = (text?: string): string[] => text === undefined ? [] : [text]

const FIELD_TEXTS: Record<string, (question: BankQuestion) => string[]> = {
  'Question': ({ question }) => [question],
  'Right option': ({ answer }) => [answer],
  'Wrong options': ({ wrong }) => wrong,
  'Explanation': ({ explanation }) => given(explanation),
  'Level': ({ difficulty }) => [difficulty],
  'Indoor / outdoor': ({ modes }) => modes,
  'WFDF rule': ({ ref }) => given(ref),
  'Source': ({ source }) => [source.title],
  'Source link': ({ source }) => [source.url],
  'Hand signal': ({ signal }) => [signal ? 'yes' : 'no'],
  'Photo': ({ image }) => given(image),
  'Answer photo': ({ answerImage }) => given(answerImage)
}

const fieldChanges = (before: BankQuestion | undefined, after: BankQuestion): FieldChange[] =>
  Object.entries(FIELD_TEXTS).map(([field, textsOf]) => {
    const old = before ? textsOf(before) : []
    const next = textsOf(after)
    return { field, removed: old.filter(text => !next.includes(text)), added: next.filter(text => !old.includes(text)) }
  }).filter(({ removed, added }) => removed.length + added.length > 0)

export const effectOf = (change: QuizChange, stored: StoredQuestion | undefined): ChangeEffect => {
  const stale = 'baseVersion' in change && stored?.version !== change.baseVersion
  return { stale, changes: 'question' in change && !stale ? fieldChanges(stored, change.question) : [] }
}
