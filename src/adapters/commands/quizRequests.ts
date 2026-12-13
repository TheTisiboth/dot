import { type QuizEdits } from '#quiz/application/edits'
import { type QuizChangeRequest } from '#quiz/domain/edits'
import { escapeHtml } from '#shared/html'
import { type Command } from './registry'

const KIND_LABELS = { create: 'New question', update: 'Edit of', archive: 'Archive of', unarchive: 'Unarchive of' }
// Taps from Telegram carry no reason: the panel's Requests page asks for one
const TELEGRAM_REJECTION = 'Rejected from Telegram'

/** A request as its reviewers read it: what, who, and the question as it would be. */
export const requestText = ({ id, change, question, requester }: QuizChangeRequest): string => {
  const questionId = 'question' in change ? change.question.id : change.id
  const answer = 'question' in change ? `\n✅ ${escapeHtml(change.question.answer)}` : ''
  return `📝 <b>Quiz change request ${id}</b>\n${KIND_LABELS[change.kind]} <code>${escapeHtml(questionId)}</code>, by ${escapeHtml(requester.name)}\n\n${escapeHtml(question)}${answer}`
}

export const requestButtons = (id: number) => ({
  inline_keyboard: [[{ text: '✅ Approve', callback_data: `quiz_requests:approve:${id}` }, { text: '❌ Reject', callback_data: `quiz_requests:reject:${id}` }]]
})

/** The owner's review from Telegram: the pending requests, each with Approve and Reject; anyone else gets nothing. */
export const quizRequestCommand = ({ edits, ownerTelegramId }: { edits: QuizEdits; ownerTelegramId: string }): Command => {
  const owner = { telegramId: ownerTelegramId, name: 'Owner (Telegram)', reviewer: true }
  return {
    name: 'quiz_requests',
    description: 'Quiz change requests waiting for a review',
    privateOnly: true,
    run: async ({ chat, reply }) => {
      if (chat.chatId !== ownerTelegramId) return
      const pending = (await edits.requests(owner)).filter(({ status }) => status === 'pending')
      if (pending.length === 0) await reply.plain('No quiz change request waiting.')
      for (const request of pending) await reply.text(requestText(request), { buttons: requestButtons(request.id) })
    },
    onButton: async ({ chat, data, reply, setButtons }) => {
      // In a private chat, its id is its user's
      if (chat.chatId !== ownerTelegramId) return
      const [decision, id] = data.split(':')
      const now = new Date()
      const result = decision === 'approve' ? await edits.approve(Number(id), owner, now) : await edits.reject(Number(id), owner, TELEGRAM_REJECTION, now)
      await setButtons({ inline_keyboard: [] })
      await reply.plain('refused' in result ? `Nothing changed: ${result.refused}` : `Request ${id} ${decision === 'approve' ? 'approved and applied' : 'rejected'}.`)
    }
  }
}
