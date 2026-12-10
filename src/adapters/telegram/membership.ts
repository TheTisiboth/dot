import { type Api, GrammyError } from 'grammy'
import { withTimeout } from '#shared/async'
import { type AdminChatMembership } from '#panel/ports'

// How long leaving the admin chat may take to end panel access
const MEMBERSHIP_CACHE_MS = 5 * 60_000
const MEMBERSHIP_TIMEOUT_MS = 5_000

const MEMBER_STATUSES = new Set(['creator', 'administrator', 'member'])

/** Whether a user is in the admin chat, asked of the Bot API at most once per MEMBERSHIP_CACHE_MS. */
export const adminChatMembership = (api: Pick<Api, 'getChatMember'>, adminChatId: string): AdminChatMembership => {
  const checked = new Map<string, { member: boolean; at: number }>()

  return async telegramId => {
    const cached = checked.get(telegramId)
    if (cached && Date.now() - cached.at < MEMBERSHIP_CACHE_MS) return cached.member

    const member = await withTimeout(api.getChatMember(adminChatId, Number(telegramId)), MEMBERSHIP_TIMEOUT_MS, 'Telegram did not say who is in the admin chat')
      .then(chatMember => MEMBER_STATUSES.has(chatMember.status) || (chatMember.status === 'restricted' && chatMember.is_member))
      // A user the chat has never seen is a Bad Request, not a status
      .catch((error: unknown) => { if (error instanceof GrammyError && error.error_code === 400) return false; throw error })
    checked.set(telegramId, { member, at: Date.now() })
    return member
  }
}
