import { type StoredQuestion } from '#quiz/domain/edits'
import { type QuizDifficulty } from '#quiz/domain/question'
import { type QuizVotes } from '#quiz/domain/votes'

// Quizzes the trend looks back on: the levels change from one quiz to the next, so ten hold a fair mix
const TREND_QUIZZES = 10
const MIN_TREND_QUIZZES = 5
// Below, one vote decides the rate
const MIN_MISSED_VOTERS = 3
const MAX_MISSED = 10
const LEVELS: QuizDifficulty[] = ['easy', 'medium', 'hard']

/** A quiz poll with at least one vote. */
export interface VotedQuiz extends QuizVotes {
  questionId: string;
  askedAt: Date;
}

/** How well the team answers the quiz over time. Every rate is the share of right votes, so a quiz weighs as much as its voters. */
export interface QuizProgress {
  /** Oldest first. `trend` is the rate over the last quizzes up to this one, null while they are too few. */
  quizzes: Array<VotedQuiz & { question: string | null; trend: number | null }>;
  /** The last quizzes' rate, and how many they are; null without any. */
  recent: { rate: number; quizzes: number } | null;
  /** The rate over as many quizzes before those; null while they are too few. */
  previousRate: number | null;
  /** How many more quizzes the trend needs to start. */
  missingForTrend: number;
  byDifficulty: Array<{ difficulty: QuizDifficulty; quizzes: number; rate: number }>;
  /** The questions in use answered wrong the most, worst first. */
  missed: Array<QuizVotes & { questionId: string; question: string; answer: string }>;
}

const sumOf = (votes: readonly QuizVotes[]): QuizVotes =>
  votes.reduce((sum, { voters, correct }) => ({ voters: sum.voters + voters, correct: sum.correct + correct }), { voters: 0, correct: 0 })

const rateOf = (votes: readonly QuizVotes[]): number => {
  const { voters, correct } = sumOf(votes)
  return correct / voters
}

export const quizProgress = (voted: readonly VotedQuiz[], questions: readonly StoredQuestion[]): QuizProgress => {
  const quizzes = [...voted].sort((a, b) => a.askedAt.getTime() - b.askedAt.getTime())
  const byId = new Map(questions.map(question => [question.id, question]))
  const upTo = (end: number) => quizzes.slice(Math.max(0, end - TREND_QUIZZES), Math.max(0, end))
  const trendAt = (end: number) => upTo(end).length >= MIN_TREND_QUIZZES ? rateOf(upTo(end)) : null
  const recent = upTo(quizzes.length)

  return {
    quizzes: quizzes.map((quiz, index) => ({ ...quiz, question: byId.get(quiz.questionId)?.question ?? null, trend: trendAt(index + 1) })),
    recent: recent.length > 0 ? { rate: rateOf(recent), quizzes: recent.length } : null,
    previousRate: trendAt(quizzes.length - TREND_QUIZZES),
    missingForTrend: Math.max(0, MIN_TREND_QUIZZES - quizzes.length),
    byDifficulty: LEVELS.flatMap(difficulty => {
      const ofLevel = quizzes.filter(({ questionId }) => byId.get(questionId)?.difficulty === difficulty)
      return ofLevel.length > 0 ? [{ difficulty, quizzes: ofLevel.length, rate: rateOf(ofLevel) }] : []
    }),
    missed: questions
      .filter(({ archived }) => !archived)
      .map(({ id, question, answer }) => ({ questionId: id, question, answer, ...sumOf(quizzes.filter(({ questionId }) => questionId === id)) }))
      .filter(({ voters, correct }) => voters >= MIN_MISSED_VOTERS && correct < voters)
      .sort((a, b) => rateOf([a]) - rateOf([b]) || b.voters - a.voters)
      .slice(0, MAX_MISSED)
  }
}
