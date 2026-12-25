import { test } from 'node:test'
import assert from 'node:assert/strict'
import { QUIZ_QUESTIONS } from '#quiz/data/index'
import { type StoredQuestion } from '#quiz/domain/edits'
import { type VotedQuiz, quizProgress } from '#quiz/domain/progress'
import { type BankQuestion, type QuizDifficulty } from '#quiz/domain/question'
import { at } from '#test/fixtures/dates'

const [TEMPLATE] = QUIZ_QUESTIONS as [BankQuestion]
const question = (id: string, difficulty: QuizDifficulty = 'easy', archived = false): StoredQuestion => ({ ...TEMPLATE, id, question: `About ${id}?`, difficulty, archived, version: 1 })
const quiz = (day: number, correct: number, voters = 10, questionId = 'stall'): VotedQuiz => ({ questionId, askedAt: at(2027, 5, day, 18, 0), voters, correct })
/** One quiz a day, each with 10 voters. */
const daily = (...corrects: number[]) => corrects.map((correct, index) => quiz(index + 1, correct))
const BANK = [question('stall')]

test('without a vote there is no rate, only how many quizzes the trend waits for', () => {
  const { recent, previousRate, missingForTrend, missed, byDifficulty } = quizProgress([], BANK)

  assert.deepEqual({ recent, previousRate, missingForTrend, missed, byDifficulty }, { recent: null, previousRate: null, missingForTrend: 5, missed: [], byDifficulty: [] })
})

test('the trend starts at the fifth quiz, oldest first, and looks back ten quizzes at most', () => {
  const { quizzes, missingForTrend } = quizProgress(daily(0, 0, 5, 5, 5, 5, 5, 5, 5, 5, 10, 10).reverse(), BANK)

  assert.deepEqual(quizzes.slice(0, 5).map(({ trend }) => trend), [null, null, null, null, 0.3])
  assert.equal(quizzes.at(9)?.trend, 0.4)
  // The two quizzes nobody got right are out of the window by now
  assert.equal(quizzes.at(-1)?.trend, 0.6)
  assert.equal(missingForTrend, 0)
})

test('a quiz weighs as much as its voters', () => {
  const { recent } = quizProgress([quiz(1, 0, 1), quiz(2, 19, 19)], BANK)

  assert.deepEqual(recent, { rate: 0.95, quizzes: 2 })
})

test('the last ten quizzes compare with the ones before, once those are enough for a rate', () => {
  const lastTen = Array.from({ length: 10 }, () => 8)

  assert.equal(quizProgress(daily(5, 5, 5, 5, ...lastTen), BANK).previousRate, null)
  const { recent, previousRate } = quizProgress(daily(5, 5, 5, 5, 5, ...lastTen), BANK)
  assert.deepEqual([recent?.rate, previousRate], [0.8, 0.5])
})

test('each level asked gets its rate, the easiest first; a question gone from the bank has no level', () => {
  const bank = [question('hard_one', 'hard'), question('easy_one')]
  const { byDifficulty, quizzes } = quizProgress([quiz(1, 2, 10, 'hard_one'), quiz(2, 9, 10, 'easy_one'), quiz(3, 1, 10, 'gone')], bank)

  assert.deepEqual(byDifficulty, [{ difficulty: 'easy', quizzes: 1, rate: 0.9 }, { difficulty: 'hard', quizzes: 1, rate: 0.2 }])
  assert.equal(quizzes.at(-1)?.question, null)
})

test('the most missed questions come worst first, over all their polls, without archived ones, those always right, nor those with too few voters', () => {
  const bank = [question('better'), question('worst'), question('perfect'), question('few'), question('old', 'easy', true)]
  const { missed } = quizProgress([
    quiz(1, 0, 10, 'better'), quiz(2, 9, 10, 'better'), quiz(3, 2, 10, 'worst'), quiz(4, 10, 10, 'perfect'), quiz(5, 0, 2, 'few'), quiz(6, 0, 10, 'old')
  ], bank)

  assert.deepEqual(missed.map(({ questionId, voters, correct }) => [questionId, voters, correct]), [['worst', 10, 2], ['better', 20, 9]])
})
