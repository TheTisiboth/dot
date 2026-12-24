import { type RulesQuizService } from '#quiz/application/service'
import { type QuizPublisher } from '#quiz/application/publisher'
import { type PracticePool, practiceQuestion } from '#quiz/application/practice'
import { type VotesRecovery } from '#quiz/application/recoverVotes'
import { EMOJIS } from '#shared/emojis'
import { formatDayTime } from '#shared/formatters'
import { type ChatTarget } from '#shared/chat'
import type { Settings } from '#config/env'
import { type Buttons, type QuizBank } from '#quiz/ports'
import { type Command } from './registry'

/** Admin commands to drive the rules quiz by hand. */
export const quizCommands = (rulesQuiz: RulesQuizService, publisher: QuizPublisher): Command[] => [
  {
    name: 'quiz_preview',
    description: 'Preview a quiz question and its answer here',
    usage: '[id]',
    adminOnly: true,
    run: async ({ args: id, chat, reply }) => {
      const question = id ? await rulesQuiz.find(id) : await rulesQuiz.pickNext()
      if (!question) {
        await reply.plain(`${EMOJIS.CROSS_MARK} No quiz question with id ${id}.`)
        return
      }
      await publisher.preview(chat, question)
    }
  },
  {
    name: 'quiz_post',
    description: 'Post the next quiz question to the rules chat',
    adminOnly: true,
    run: async ({ reply }) => {
      const question = await rulesQuiz.postNext(new Date())
      await reply.plain(`${EMOJIS.CHECK_MARK} Quiz question posted: ${question.id} (${question.difficulty})`)
    }
  },
  {
    name: 'quiz_answer',
    description: 'Post the answer to the latest quiz question now',
    adminOnly: true,
    run: async ({ reply }) => {
      const question = await rulesQuiz.answerLatest(new Date())
      await reply.plain(question
        ? `${EMOJIS.CHECK_MARK} Quiz answer posted: ${question.id}`
        : `${EMOJIS.WARNING} Nothing to answer: no quiz question in the rules chat, or the latest one is answered already. A /quiz_preview comes with its answer.`)
    }
  }
]

/** Fills in the votes of polls from before the bot kept them: one first, to compare with Telegram, the rest only when asked. */
export const quizVotesCommand = (rulesQuiz: Pick<RulesQuizService, 'find'>, recoverVotes: VotesRecovery): Command => ({
  name: 'quiz_votes',
  description: 'Recover the votes of the newest quiz poll that has none stored, or of all',
  usage: '[all]',
  adminOnly: true,
  run: async ({ args, reply }) => {
    const all = args === 'all'
    if (all) await reply.plain('Reading the polls one by one: a few seconds each.')
    const polls = await recoverVotes(all ? 'all' : 'newest')
    const [newest] = polls
    if (!newest) {
      await reply.plain(`${EMOJIS.CHECK_MARK} Nothing to recover: every quiz poll has its votes.`)
      return
    }
    if (all) {
      const failed = polls.filter(({ votes }) => !votes).length
      await reply.plain([
        `${EMOJIS.CHECK_MARK} Votes recovered: ${polls.length - failed} of ${polls.length} polls.`,
        ...failed ? [`${EMOJIS.WARNING} Failed: ${failed}. The log has the details, /quiz_votes all tries them again.`] : []
      ].join('\n'))
      return
    }
    const { questionId, postedAt, votes } = newest
    const question = (await rulesQuiz.find(questionId))?.question ?? 'No longer in the quiz'
    await reply.plain([
      votes ? `${EMOJIS.CHECK_MARK} Votes recovered: ${votes.voters} voted, ${votes.correct} right` : `${EMOJIS.CROSS_MARK} Could not read the votes, the log has the details`,
      `${question} (${questionId})`,
      `Posted ${formatDayTime(postedAt)}`,
      ...votes ? ['', 'Compare with the poll in the rules chat. If it matches, /quiz_votes all does the others.'] : []
    ].join('\n'))
  }
})

// Keeps a tapping spree from flooding the chat (and the bot's Telegram send quota)
export const PRACTICE_INTERVAL_MS = 5_000

const isPracticePool = (data: string): data is PracticePool => data === 'signals' || data === 'indoor' || data === 'outdoor'

// The pool rides in the button data: nothing to remember between taps, nor to lose on restart
const practiceButtons = (pool: PracticePool): Buttons => ({
  inline_keyboard: [[
    { text: 'Another', callback_data: `quiz:${pool}` },
    { text: 'Indoor', callback_data: 'quiz:indoor' },
    { text: 'Outdoor', callback_data: 'quiz:outdoor' },
    { text: 'Signals', callback_data: 'quiz:signals' }
  ]]
})

interface PracticeDeps {
  publisher: QuizPublisher;
  settings: Settings;
  bank: QuizBank;
  random?: () => number;
}

/**
 * /quiz in a private chat: a random question and its answer, never the rules chat's. Its history
 * is the quiz memory and is read in the rules chat only, so practice changes nothing there.
 */
export const practiceCommand = ({ publisher, settings, bank, random = Math.random }: PracticeDeps): Command => {
  // shortcut: lost on restart, which only lifts the limit for a few seconds
  const lastSentAt = new Map<string, number>()

  const practise = async (chat: ChatTarget, pool: PracticePool): Promise<void> => {
    const now = Date.now()
    if (now - (lastSentAt.get(chat.chatId) ?? -Infinity) < PRACTICE_INTERVAL_MS) return
    lastSentAt.set(chat.chatId, now)
    await publisher.preview(chat, await practiceQuestion(bank, pool, random), practiceButtons(pool))
  }

  return {
    name: 'quiz',
    description: 'Practise with a random rules quiz question (private chat)',
    privateOnly: true,
    run: ({ chat }) => practise(chat, settings().rulesQuiz.mode),
    onButton: async ({ data, chat }) => { if (isPracticePool(data)) await practise(chat, data) }
  }
}
