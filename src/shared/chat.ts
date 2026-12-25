import { link } from '#shared/html'

/** A chat, optionally one forum topic in it. */
export interface ChatTarget {
  chatId: string;
  threadId?: number;
}

/** A t.me link works for supergroups only, whose ids are -100 followed by the channel id. */
export const messageUrl = ({ chatId, threadId }: ChatTarget, messageId: number): string | undefined => {
  const channelId = /^-100(\d+)$/.exec(chatId)?.[1]
  return channelId && `https://t.me/c/${channelId}/${threadId ? `${threadId}/` : ''}${messageId}`
}

export const messageLink = (chat: ChatTarget, messageId: number, text = 'open it'): string => {
  const url = messageUrl(chat, messageId)
  return url ? link(url, text) : `message <code>${messageId}</code>`
}
