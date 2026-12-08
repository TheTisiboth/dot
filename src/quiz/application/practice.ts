import { QUIZ_QUESTIONS, isSignalQuestion } from '#quiz/data'
import { randomItem } from '#quiz/domain/picker'
import { type QuizMode, type QuizQuestion } from '#quiz/domain/question'

export type PracticePool = QuizMode | 'signals'

/** A random question of `pool`, for /quiz: the rules chat's history plays no part. */
export const practiceQuestion = (pool: PracticePool, random: () => number): QuizQuestion =>
  randomItem(pool === 'signals' ? QUIZ_QUESTIONS.filter(q => isSignalQuestion(q.id)) : QUIZ_QUESTIONS.filter(q => q.modes.includes(pool)), random)
