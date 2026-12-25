import { pickQuestion } from '#quiz/domain/picker'
import { answerTimeFor } from '#quiz/domain/answer'
import { type QuizPublisher } from './publisher'
import type { Settings } from '#config/env'
import { type BankQuestion } from '#quiz/domain/question'
import { type FailureAlert, type PartResult } from '#shared/report'
import { withTimeout } from '#shared/async'
import { formatDateTimeLocale } from '#shared/formatters'
import { errorMessage, log } from '#shared/logger'
import { type ChatTarget } from '#shared/chat'
import { type LatestQuiz, type NextTraining, type QuizBank, type QuizHistory, type QuizStore, type Timer } from '#quiz/ports'

// A stuck post ends in a logged error rather than silence, and frees the queue for the next one
const POST_TIMEOUT_MS = 3 * 60_000
const RETRY_DELAY_MS = 10 * 60_000

export const QUIZ_PART_NAMES = { quiz: 'Quiz question', quizAnswer: 'Quiz answer' } as const

export interface RulesQuizDeps {
  /** The rules chat; undefined when none is configured. */
  chat: ChatTarget | undefined;
  settings: Settings;
  publisher: QuizPublisher;
  nextTraining: NextTraining;
  history: QuizHistory;
  timer: Timer;
  bank: QuizBank;
  store: Pick<QuizStore, 'recordPost' | 'recordAnswer'>;
  alertFailures: FailureAlert;
}

/**
 * Posts the rules quiz: one poll the day before each training, picked from the quiz history,
 * then its answer behind a spoiler, RULES_ANSWER_DELAY_MINUTES later.
 */
export class RulesQuizService {
  private readonly deps: RulesQuizDeps
  // Posts and answers run one after another: two overlapping ones would read the same history,
  // and could post the same question or answer the same poll twice
  private queue: Promise<unknown> = Promise.resolve()
  private cancelAnswer?: () => void
  private cancelRetry?: () => void
  private pendingAnswer?: { quizMessageId: number; questionId: string; at: Date }
  // What this process posted and answered: the history misses it when its database write failed
  private lastPosted?: LatestQuiz
  private readonly answeredIds = new Set<number>()

  constructor(deps: RulesQuizDeps) {
    this.deps = deps
  }

  /**
   * Called by the day-before run: never throws, so a quiz failure never affects the training posts.
   * A failed post is retried once, later: a network blip at send time must not cost the quiz.
   * `since`, on a catch-up after a restart: the run it missed, so a quiz posted since then is not posted again.
   */
  async sendScheduled(now: Date, since?: Date): Promise<PartResult> {
    if (!this.deps.settings().rulesQuiz.enabled) {
      log.scheduler('Rules quiz disabled, skipping')
      return { status: 'skipped', reason: 'off' }
    }

    if (since) {
      try {
        const latest = this.lastPosted ?? await this.deps.history.getLatestQuiz(this.rulesChat())
        if (latest && latest.postedAt >= since) {
          log.scheduler('⏭️  Rules quiz already posted')
          return { status: 'skipped', reason: 'already posted' }
        }
      } catch (error) {
        log.error('Looking for the rules quiz before sending it', error)
        return { status: 'failed', error: errorMessage(error) }
      }
    }

    this.cancelRetry?.()
    log.scheduler('❓ Sending rules quiz')

    try {
      await this.postNext(now)
      return { status: 'sent' }
    } catch (error) {
      log.error('Sending rules quiz', error)
      log.scheduler(`🔁 Rules quiz retry in ${RETRY_DELAY_MS / 60_000} min`)
      this.cancelRetry = this.deps.timer(new Date(now.getTime() + RETRY_DELAY_MS), firedAt => { void this.retryScheduled(firedAt) })
      return { status: 'failed', error: `${errorMessage(error)}, retrying in ${RETRY_DELAY_MS / 60_000} min` }
    }
  }

  private async retryScheduled(now: Date): Promise<void> {
    try {
      await this.postNext(now)
    } catch (error) {
      log.error('Retrying rules quiz (giving up until the next training)', error)
      await this.deps.alertFailures({ quiz: { status: 'failed', error: errorMessage(error) } }, QUIZ_PART_NAMES)
    }
  }

  /** Posts the next question to the rules chat, even when the quiz is disabled (used by /quiz_post). The answer is due from `now`. */
  async postNext(now: Date): Promise<BankQuestion> {
    const { question, quizMessageId } = await this.enqueue(() =>
      withTimeout(this.pickAndPost(now), POST_TIMEOUT_MS, `Rules quiz post timed out after ${POST_TIMEOUT_MS / 60_000} min`)
    )
    this.lastPosted = { messageId: quizMessageId, questionId: question.id, postedAt: now, answered: false }
    // Armed from the post itself: the history misses this poll when its write failed
    if (this.deps.settings().rulesQuiz.enabled) this.armAnswerFor(quizMessageId, question.id, now, now)
    return question
  }

  /** Answers the newest poll now, unless it already was (used by /quiz_answer and the answer timer). */
  async answerLatest(now: Date): Promise<BankQuestion | undefined> {
    return await this.enqueue(() => this.answerLatestQuiz(now))
  }

  /**
   * Arms the answer for the newest poll found in the history, on startup. A time already passed
   * fires at once (catch-up); the history check keeps it from answering twice. Never throws.
   */
  async armAnswer(now: Date): Promise<void> {
    if (!this.deps.settings().rulesQuiz.enabled) return

    try {
      const latest = await this.deps.history.getLatestQuiz(this.rulesChat())
      if (latest && !latest.answered) this.armAnswerFor(latest.messageId, latest.questionId, latest.postedAt, now)
    } catch (error) {
      log.error('Arming rules quiz answer', error)
    }
  }

  private armAnswerFor(quizMessageId: number, questionId: string, postedAt: Date, now: Date): void {
    this.cancelAnswer?.()

    const answerAt = answerTimeFor(postedAt, this.deps.settings().rulesQuiz.answerDelayMinutes)
    log.scheduler(`⏰ Rules quiz answer armed for ${answerAt <= now ? 'now (catch-up)' : formatDateTimeLocale(answerAt)}`)

    this.pendingAnswer = { quizMessageId, questionId, at: answerAt }
    this.cancelAnswer = this.deps.timer(answerAt, firedAt => {
      this.pendingAnswer = undefined
      void this.answerOnTimer(quizMessageId, firedAt)
    })
  }

  /** Disarms the pending answer and retry. */
  stop(): void {
    this.cancelAnswer?.()
    this.cancelRetry?.()
    this.pendingAnswer = undefined
  }

  /** The answer the timer will post, unless /quiz_answer already did. */
  answerDue(): { questionId: string; at: Date } | undefined {
    const pending = this.pendingAnswer
    return pending && !this.answeredIds.has(pending.quizMessageId) ? { questionId: pending.questionId, at: pending.at } : undefined
  }

  /**
   * Answers only the poll the timer was armed for: a post queued just before it fires makes a
   * newer poll the latest, and that one's answer is not due yet.
   */
  private async answerOnTimer(quizMessageId: number, now: Date): Promise<void> {
    try {
      await this.enqueue(() => this.answerLatestQuiz(now, quizMessageId))
    } catch (error) {
      log.error('Answering rules quiz', error)
      await this.deps.alertFailures({ quizAnswer: { status: 'failed', error: errorMessage(error) } }, QUIZ_PART_NAMES)
    }
  }

  /** A failed task must not block the ones queued after it. */
  private async enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(task)
    this.queue = run.catch(() => undefined)
    return await run
  }

  private async pickAndPost(now: Date): Promise<{ question: BankQuestion; quizMessageId: number }> {
    const chat = this.rulesChat()
    const question = await this.pickNext()
    const { messageId: quizMessageId, pollId } = await this.deps.publisher.post(chat, question)
    log.scheduler(`❓ Rules quiz posted: ${question.id} (${question.difficulty})`)
    await this.record('post', () => this.deps.store.recordPost(chat, { messageId: quizMessageId, questionId: question.id, postedAt: now, pollId }))
    return { question, quizMessageId }
  }

  /** The poll or answer is out: a failed write must not throw, or the post would be retried and sent twice. */
  private async record(what: string, write: () => Promise<void>): Promise<void> {
    try {
      await write()
    } catch (error) {
      log.error(`Recording the rules quiz ${what} in the database`, error)
    }
  }

  private async answerLatestQuiz(now: Date, onlyQuizMessageId?: number): Promise<BankQuestion | undefined> {
    const chat = this.rulesChat()
    const latest = this.unansweredPost(onlyQuizMessageId) ?? await this.deps.history.getLatestQuiz(chat)
    const reason = this.answerSkipReason(latest, onlyQuizMessageId)

    if (!latest || reason) {
      log.scheduler(`⏭️  Rules quiz answer skipped - ${reason}`)
      return undefined
    }

    const question = await this.deps.bank.find(latest.questionId)
    if (!question) {
      log.warn('Rules quiz', `Question ${latest.questionId} is no longer in the bank - not answering`)
      return undefined
    }

    await this.deps.publisher.answer(chat, question, latest.messageId)
    this.answeredIds.add(latest.messageId)
    await this.record('answer', () => this.deps.store.recordAnswer(chat, latest.messageId, now))
    log.scheduler(`✅ Rules quiz answered: ${question.id}`)
    return question
  }

  private answerSkipReason(latest: LatestQuiz | undefined, onlyQuizMessageId?: number): string | undefined {
    if (!latest) return 'no quiz posted'
    if (onlyQuizMessageId !== undefined && latest.messageId !== onlyQuizMessageId) return 'a newer quiz was posted'
    if (latest.answered || this.answeredIds.has(latest.messageId)) return 'already answered'
    return undefined
  }

  /**
   * The poll this process posted, while it is unanswered: it is the quiz to answer even when
   * the history misses it.
   */
  private unansweredPost(onlyQuizMessageId?: number): LatestQuiz | undefined {
    const post = this.lastPosted
    if (!post || this.answeredIds.has(post.messageId)) return undefined
    if (onlyQuizMessageId !== undefined && post.messageId !== onlyQuizMessageId) return undefined
    return post
  }

  /** The question with `id`, if the bank still has it. */
  async find(id: string): Promise<BankQuestion | undefined> {
    return await this.deps.bank.find(id)
  }

  /** Picks the way the scheduler does: the next training's season mode, minus what the rules chat already got (hand signals every other one with RULES_SIGNALS_EVERY_OTHER). */
  async pickNext(): Promise<BankQuestion> {
    const mode = this.deps.nextTraining.mode()
    const [questions, askedIds] = await Promise.all([this.deps.bank.all(), this.deps.history.getAskedQuizIds(this.rulesChat())])
    const signalIds = new Set(questions.filter(q => q.signal).map(q => q.id))
    const isFocus = this.deps.settings().rulesQuiz.signalsEveryOther ? (id: string) => signalIds.has(id) : undefined
    return pickQuestion(questions, mode, askedIds, Math.random, isFocus)
  }

  private rulesChat(): ChatTarget {
    const { chat } = this.deps
    if (!chat) throw new Error('RULES_CHAT_ID is not set')
    return chat
  }
}
