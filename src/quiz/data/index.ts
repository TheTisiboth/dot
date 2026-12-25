import { type BankQuestion, type QuizBatch } from '#quiz/domain/question'
import { annotations } from '#quiz/data/annotations'
import { changes } from '#quiz/data/changes'
import { indoor } from '#quiz/data/indoor'
import { rulesCh01to08 } from '#quiz/data/rulesCh01to08'
import { rulesCh09to14 } from '#quiz/data/rulesCh09to14'
import { rulesCh15to20 } from '#quiz/data/rulesCh15to20'
import { signals } from '#quiz/data/signals'

export const QUIZ_BATCHES: QuizBatch[] = [signals, rulesCh01to08, rulesCh09to14, rulesCh15to20, indoor, annotations, changes]

/** The bank as written in these files: the fixture the seed loads into the database, its source of truth. */
export const QUIZ_QUESTIONS: BankQuestion[] = QUIZ_BATCHES.flatMap(batch =>
  batch.questions.map(question => ({ ...question, source: batch.source, signal: batch === signals }))
)

export const findQuizQuestion = (id: string): BankQuestion | undefined => QUIZ_QUESTIONS.find(q => q.id === id)
