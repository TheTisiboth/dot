import { type BankQuestion, type QuizBatch } from '#quiz/domain/question'
import { annotations } from './annotations.ts'
import { changes } from './changes.ts'
import { indoor } from './indoor.ts'
import { rulesCh01to08 } from './rulesCh01to08.ts'
import { rulesCh09to14 } from './rulesCh09to14.ts'
import { rulesCh15to20 } from './rulesCh15to20.ts'
import { signals } from './signals.ts'

export const QUIZ_BATCHES: QuizBatch[] = [signals, rulesCh01to08, rulesCh09to14, rulesCh15to20, indoor, annotations, changes]

/** The bank as written in these files: the fixture the seed loads into the database, its source of truth. */
export const QUIZ_QUESTIONS: BankQuestion[] = QUIZ_BATCHES.flatMap(batch =>
  batch.questions.map(question => ({ ...question, source: batch.source, signal: batch === signals }))
)

export const findQuizQuestion = (id: string): BankQuestion | undefined => QUIZ_QUESTIONS.find(q => q.id === id)
