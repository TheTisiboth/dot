import { type BankQuestion } from './question'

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

type ChangeStatus = 'pending' | 'approved' | 'rejected'

export interface QuizChangeRequest {
  id: number;
  change: QuizChange;
  /** The question's text: an archive or unarchive change holds only its id. */
  question: string;
  requester: { telegramId: string; name: string };
  status: ChangeStatus;
  reason?: string;
  createdAt: Date;
  reviewedAt?: Date;
}

export const changedId = (change: QuizChange): string => 'question' in change ? change.question.id : change.id
