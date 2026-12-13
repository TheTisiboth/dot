import { type Api, GrammyError } from 'grammy'
import { withTimeout } from '#shared/async'
import { type ChatMembership } from '#panel/ports'

// How long leaving a chat may take to end the panel access it gave
const MEMBERSHIP_CACHE_MS = 5 * 60_000
const MEMBERSHIP_TIMEOUT_MS = 5_000

const MEMBER_STATUSES = new Set(['creator', 'administrator', 'member'])

// These say the bot cannot look into the chat, not that the user is out of it
const CHAT_UNREADABLE = /chat not found|member list is inaccessible|CHAT_ADMIN_REQUIRED/i

/** Whether a user is in a chat, asked of the Bot API at most once per MEMBERSHIP_CACHE_MS. */
export const chatMembership = (api: Pick<Api, 'getChatMember'>): ChatMembership => {
  const checked = new Map<string, { member: boolean; at: number }>()

  return async (chatId, telegramId) => {
    const key = `${chatId}:${telegramId}`
    const cached = checked.get(key)
    if (cached && Date.now() - cached.at < MEMBERSHIP_CACHE_MS) return cached.member

    const member = await withTimeout(api.getChatMember(chatId, Number(telegramId)), MEMBERSHIP_TIMEOUT_MS, `Telegram did not say who is in chat ${chatId}`)
      .then(chatMember => MEMBER_STATUSES.has(chatMember.status) || (chatMember.status === 'restricted' && chatMember.is_member))
      // A user the chat has never seen is a Bad Request, not a status
      .catch((error: unknown) => { if (error instanceof GrammyError && error.error_code === 400 && !CHAT_UNREADABLE.test(error.description)) return false; throw error })
    checked.set(key, { member, at: Date.now() })
    return member
  }
}
