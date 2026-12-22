import { type Api, GrammyError, InputFile } from 'grammy'
import type { InlineKeyboardMarkup } from 'grammy/types'
import { type ChatTarget } from '#shared/chat'
import { log } from '#shared/logger'

/** Sends to one chat and topic; each method resolves to the sent message's id. */
export interface Sender {
  /** HTML; `fallback` is sent instead when Telegram cannot parse it, so the message is not lost. `replyIfThere` replies too, but is no reply when that message is gone, where `replyTo` fails. */
  text: (html: string, options?: { replyTo?: number; replyIfThere?: number; linkPreview?: boolean; fallback?: string; buttons?: InlineKeyboardMarkup }) => Promise<number>;
  /** Replaces a text message and its buttons; none given, none left. */
  edit: (messageId: number, html: string, options?: { linkPreview?: boolean; buttons?: InlineKeyboardMarkup }) => Promise<void>;
  /** On top of the chat, without a notification. */
  pin: (messageId: number) => Promise<void>;
  /** No error when Telegram refuses, as for a message already unpinned or deleted: trying again would not help. */
  unpin: (messageId: number) => Promise<void>;
  /** Plain text: for content that may hold HTML characters. */
  plain: (text: string, options?: { replyTo?: number }) => Promise<number>;
  /** A local image; the caption is HTML. */
  photo: (path: string, options?: { caption?: string; spoiler?: boolean; replyTo?: number; buttons?: InlineKeyboardMarkup }) => Promise<number>;
  /** Anonymous quiz-type poll: each voter sees the right option as soon as they vote. */
  poll: (question: string, options: string[], quiz: { correctOptionId: number; replyTo?: number; buttons?: InlineKeyboardMarkup }) => Promise<{ messageId: number; pollId: string }>;
}

const isParseError = (error: unknown): boolean =>
  error instanceof GrammyError && error.error_code === 400 && error.description.includes("can't parse entities")

/** Telegram refuses an edit that changes nothing. */
export const isNotModified = (error: unknown): boolean =>
  error instanceof GrammyError && error.description.includes('message is not modified')

/** The one place the bot sends messages: a sender for each chat. */
export const senderFor = (api: Api) => ({ chatId, threadId }: ChatTarget): Sender => {
  const target = (replyTo?: number) => {
    log.bot(`Sending message to chat ${chatId}${threadId ? ` (thread ${threadId})` : ''}`)
    return {
      ...(threadId ? { message_thread_id: threadId } : {}),
      ...(replyTo ? { reply_to_message_id: replyTo } : {})
    }
  }

  return {
    text: async (html, { replyTo, replyIfThere, linkPreview = true, fallback, buttons } = {}) => {
      const options = {
        parse_mode: 'HTML',
        ...target(replyTo),
        ...(replyIfThere && { reply_parameters: { message_id: replyIfThere, allow_sending_without_reply: true } }),
        ...(!linkPreview && { link_preview_options: { is_disabled: true } }),
        ...(buttons && { reply_markup: buttons })
      } as const
      try {
        return (await api.sendMessage(chatId, html, options)).message_id
      } catch (error) {
        if (!fallback || !isParseError(error)) throw error
        log.error('Telegram rejected the message, sending the template instead', error)
        return (await api.sendMessage(chatId, fallback, options)).message_id
      }
    },

    edit: async (messageId, html, { linkPreview = true, buttons } = {}) => {
      await api.editMessageText(chatId, messageId, html, {
        parse_mode: 'HTML',
        ...(!linkPreview && { link_preview_options: { is_disabled: true } }),
        ...(buttons && { reply_markup: buttons })
      }).catch((error: unknown) => { if (!isNotModified(error)) throw error })
    },

    pin: async messageId => {
      await api.pinChatMessage(chatId, messageId, { disable_notification: true })
    },

    unpin: async messageId => {
      await api.unpinChatMessage(chatId, messageId).catch((error: unknown) => {
        if (!(error instanceof GrammyError && error.error_code === 400)) throw error
        log.error(`Telegram refused to unpin message ${messageId}`, error)
      })
    },

    plain: async (text, { replyTo } = {}) =>
      (await api.sendMessage(chatId, text, target(replyTo))).message_id,

    photo: async (path, { caption, spoiler, replyTo, buttons } = {}) =>
      (await api.sendPhoto(chatId, new InputFile(path), {
        ...target(replyTo),
        ...(caption && { caption, parse_mode: 'HTML' }),
        ...(spoiler && { has_spoiler: true }),
        ...(buttons && { reply_markup: buttons })
      })).message_id,

    poll: async (question, options, { correctOptionId, replyTo, buttons }) => {
      const { message_id, poll } = await api.sendPoll(chatId, question, options, {
        ...target(replyTo),
        is_anonymous: true,
        type: 'quiz',
        correct_option_ids: [correctOptionId],
        ...(buttons && { reply_markup: buttons })
      })
      return { messageId: message_id, pollId: poll.id }
    }
  }
}
