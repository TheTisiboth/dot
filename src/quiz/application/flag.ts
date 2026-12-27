import { type QuizFlag } from '#quiz/domain/flag'
import { type QuizBank, type QuizFlagStore } from '#quiz/ports'

interface FlagDeps {
  bank: Pick<QuizBank, 'find'>;
  store: Pick<QuizFlagStore, 'record'>;
}

/** Records a person's flag on a question; false when the bank has no such question. */
export const flagQuestion = async ({ bank, store }: FlagDeps, flag: QuizFlag, telegramId: string): Promise<boolean> => {
  if (!await bank.find(flag.questionId)) return false
  await store.record(flag, telegramId)
  return true
}

/** Takes a person's own flag back. Not in the audit log, which would keep who flagged (DOT-012). */
export const flagRemoval = (store: Pick<QuizFlagStore, 'remove'>) => async (questionId: string, telegramId: string): Promise<{ id: string } | { refused: string }> =>
  await store.remove(questionId, telegramId) ? { id: questionId } : { refused: 'your flag is already gone' }
