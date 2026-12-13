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
