import { type QuizEdits, type RequestNotice } from '#quiz/application/edits'
import { type QuizChangeRequest } from '#quiz/domain/edits'
import { type Messenger } from '#quiz/ports'
import type { Settings } from '#config/env'
import { type ChatTarget } from '#shared/chat'
import { escapeHtml } from '#shared/html'
import { type Command } from '#adapters/commands/registry'

const KIND_LABELS = { create: 'New question', update: 'Edit of', archive: 'Archive of', unarchive: 'Unarchive of' }
// Taps from Telegram carry no reason: the panel's Quiz requests page asks for one
const TELEGRAM_REJECTION = 'Rejected from Telegram'

// Kept under a message's limit: the panel shows every change in full
const TEXT_ROOM = 300
const CHANGES_ROOM = 3000

// By character: half an emoji would make Telegram refuse the message
const shortened = (text: string): string => {
  const characters = Array.from(text)
  return escapeHtml(characters.length > TEXT_ROOM ? `${characters.slice(0, TEXT_ROOM).join('')}…` : text)
}

const effectLines = ({ change, effect }: QuizChangeRequest): string[] => {
  if (!effect) return []
  if (effect.stale) return ['⚠️ This question was edited after the request was made, so it can\'t be approved. Reject it and ask for a new one.']
  if (change.kind === 'update' && effect.changes.length === 0) return ['No difference with the question as it is now.']
  const lines = effect.changes.flatMap(({ field, removed, added }) => [`<b>${field}</b>`, ...removed.map(text => `➖ ${shortened(text)}`), ...added.map(text => `➕ ${shortened(text)}`)])
  const end = lines.findIndex((_, index) => lines.slice(0, index + 1).join('\n').length > CHANGES_ROOM)
  return end === -1 ? lines : [...lines.slice(0, end), '… the rest is on the panel.']
}

/** A request as its reviewers read it: what, who, and what approving it would change. */
export const requestText = (request: QuizChangeRequest): string => {
  const { id, change, questionId, question, requester } = request
  // A new question's text is among its changes
  const named = change.kind === 'create' ? '' : shortened(question)
  return `📝 <b>Quiz change request ${id}</b>\n${KIND_LABELS[change.kind]} <code>${escapeHtml(questionId)}</code>, by ${escapeHtml(requester.name)}${[named, effectLines(request).join('\n')].filter(Boolean).map(part => `\n\n${part}`).join('')}`
}

const requestButtons = (id: number) => ({
  inline_keyboard: [[{ text: '✅ Approve', callback_data: `quiz_requests:approve:${id}` }, { text: '❌ Reject', callback_data: `quiz_requests:reject:${id}` }]]
})

interface NoticesDeps {
  settings: Settings;
  messenger: Messenger;
  trainerChat: ChatTarget;
  panelUrl: URL;
  ownerTelegramId: string | undefined;
}

/** Who hears that a request waits: the trainers, who review it on the panel, and the owner, who can from Telegram. */
export const requestNotices = ({ settings, messenger, trainerChat, panelUrl, ownerTelegramId }: NoticesDeps): RequestNotice[] => [
  {
    to: 'the trainer chat',
    send: async request => {
      const { enabled, requestNoticesEnabled } = settings().rulesQuiz
      if (enabled && requestNoticesEnabled) await messenger(trainerChat).text(`${requestText(request)}\n\n<a href="${new URL('/requests', panelUrl).href}">Review it on the panel</a>`)
    }
  },
  ...ownerTelegramId === undefined
    ? []
    : [{
        to: 'the owner in private (they have to start the bot there once)',
        send: (request: QuizChangeRequest) => messenger({ chatId: ownerTelegramId }).text(requestText(request), { buttons: requestButtons(request.id) })
      }]
]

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
