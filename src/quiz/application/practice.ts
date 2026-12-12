import { randomItem } from '#quiz/domain/picker'
import { type BankQuestion, type QuizMode } from '#quiz/domain/question'
import { type QuizBank } from '#quiz/ports'

export type PracticePool = QuizMode | 'signals'

/** A random question of `pool`, for /quiz: the rules chat's history plays no part. */
export const practiceQuestion = async (bank: QuizBank, pool: PracticePool, random: () => number): Promise<BankQuestion> => {
  const questions = await bank.asked()
  return randomItem(pool === 'signals' ? questions.filter(q => q.signal) : questions.filter(q => q.modes.includes(pool)), random)
}
