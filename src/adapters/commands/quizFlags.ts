import type { InlineKeyboardMarkup } from 'grammy/types'
import { flagQuestion } from '#quiz/application/flag'
import { type FlagReason } from '#quiz/domain/flag'
import { type Buttons, type QuizBank, type QuizFlagStore } from '#quiz/ports'
import { EMOJIS } from '#shared/emojis'
import { type PostButtons } from '#adapters/commands/registry'

const NAME = 'quiz_flag'

const REASON_LABELS: Record<FlagReason, string> = { wrongAnswer: 'Wrong answer', unclear: 'Unclear', typo: 'Typo', other: 'Something else' }
const isReason = (data: string): data is FlagReason => Object.hasOwn(REASON_LABELS, data)

/** Under each quiz poll. The question's id rides in the button data: nothing to remember between taps, nor to lose on restart. */
export const flagButtons = (questionId: string): Buttons => ({
  inline_keyboard: [[{ text: '🚩 Flag this question', callback_data: `${NAME}:${questionId}` }]]
})

const reasonButtons = (questionId: string): InlineKeyboardMarkup => {
  const button = (reason: FlagReason) => ({ text: REASON_LABELS[reason], callback_data: `${NAME}:${questionId}:${reason}` })
  return { inline_keyboard: [[button('wrongAnswer'), button('unclear')], [button('typo'), button('other')]] }
}

interface FlagButtonDeps {
  bank: Pick<QuizBank, 'find'>;
  store: Pick<QuizFlagStore, 'record'>;
  /** Undefined without the admin panel: no link to fix the question then. */
  panelUrl: URL | undefined;
}

/** Flagging a quiz question: a tap asks why, the next one records it. Only the person tapping sees any of it. */
export const quizFlagButtons = ({ bank, store, panelUrl }: FlagButtonDeps): PostButtons => ({
  name: NAME,
  onButton: async ({ data, userId, whisper }) => {
    const [questionId, reason] = data.split(':')
    if (reason === undefined) {
      await whisper('🚩 What\'s wrong with this question?\nOnly you can see this.', reasonButtons(questionId))
      return
    }
    if (!isReason(reason)) return
    if (!await flagQuestion({ bank, store }, { questionId, reason, flaggedAt: new Date() }, userId)) {
      await whisper(`${EMOJIS.WARNING} This question is no longer in the quiz.`)
      return
    }
    const thanks = `${EMOJIS.CHECK_MARK} Thanks, flagged: ${REASON_LABELS[reason]}.`
    if (!panelUrl) {
      await whisper(thanks)
      return
    }
    await whisper(`${thanks}\nYou can also fix it yourself:`, { inline_keyboard: [[{ text: '✏️ Open the question', url: new URL(`/quiz/${questionId}`, panelUrl).href }]] })
  }
})
