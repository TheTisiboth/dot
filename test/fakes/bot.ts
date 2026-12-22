import { type Bot, GrammyError } from 'grammy'
import type { BotCommand, BotCommandScope, Message } from 'grammy/types'

interface SentMessage {
  kind: 'message' | 'photo' | 'poll';
  chatId: string;
  text: string;
  options: Record<string, unknown>;
  messageId: number;
}

interface CommandMenu {
  commands: readonly BotCommand[];
  options?: { scope?: BotCommandScope };
}

type Middleware = (ctx: { msg: Message & { text: string }; me: { username: string } }, next: () => Promise<void>) => Promise<unknown>
type TapHandler = (ctx: { callbackQuery: { id: string; data: string; message: Message; from: { id: number; is_bot: false; first_name: string } } }) => Promise<unknown>

/** What one person alone sees: a new message answering a tap, or a change to one they already have. */
interface Whisper { to: 'tap' | number; text: string; markup: unknown }

export const BOT_USERNAME = 'dot_bot'

/** Where a command is typed: a group, optionally a forum topic in it, or a private chat. */
interface CommandOrigin { chatId: number; topicId?: number; private?: boolean }

/** The message whose button is tapped; `ephemeralId` when only the person tapping sees it. */
interface TapOrigin extends CommandOrigin { messageId: number; ephemeralId?: number; userId?: number }

/** A Bot API stand-in recording what is sent where. Sends to `failingChat` throw, as a Telegram outage would; set it to undefined to recover. `rejectNextParse` makes the next send fail as unparsable HTML. */
export const makeFakeBot = ({ failingChat }: { failingChat?: string } = {}) => {
  let nextMessageId = 1
  const middlewares: Middleware[] = []
  const tapHandlers: TapHandler[] = []

  function on(filter: 'message:text', handler: Middleware): void
  function on(filter: 'callback_query:data', handler: TapHandler): void
  function on(filter: string, handler: Middleware | TapHandler): void {
    // The library boundary: grammY types each handler by its filter
    if (filter === 'message:text') middlewares.push(handler as Middleware)
    else tapHandlers.push(handler as TapHandler)
  }

  const record = (kind: SentMessage['kind'], chatId: string | number, text: string, options: Record<string, unknown>) => {
    const messageId = nextMessageId++
    fake.sent.push({ kind, chatId: String(chatId), text, options, messageId })
    return { message_id: messageId }
  }
  const chatOf = ({ chatId, private: isPrivate }: CommandOrigin) =>
    isPrivate ? { id: chatId, type: 'private', first_name: 'Player' } as const : { id: chatId, type: 'supergroup', title: 'Team' } as const

  const fake = {
    failingChat,
    rejectNextParse: false,
    sent: [] as SentMessage[],
    menus: [] as CommandMenu[],
    acknowledged: [] as string[],
    toasts: [] as string[],
    pins: [] as Array<{ messageId: number; pinned: boolean }>,
    buttonEdits: [] as Array<{ chatId: string; messageId: number; markup: unknown }>,
    edits: [] as Array<{ chatId: string; messageId: number; text: string; options: Record<string, unknown> }>,
    whispers: [] as Whisper[],

    sentTo: (chatId: string | number) => fake.sent.filter(message => message.chatId === String(chatId)),

    api: {
      sendMessage: async (chatId: string | number, text: string, options: Record<string, unknown> = {}) => {
        if (String(chatId) === fake.failingChat) throw new Error('Telegram is down')
        if (fake.rejectNextParse) {
          fake.rejectNextParse = false
          const description = "Bad Request: can't parse entities: can't find end of the entity"
          throw new GrammyError(description, { ok: false, error_code: 400, description }, 'sendMessage', {})
        }
        return record('message', chatId, text, options)
      },
      sendPhoto: async (chatId: string | number, _photo: unknown, options: Record<string, unknown> = {}) =>
        record('photo', chatId, String(options.caption ?? ''), options),
      sendPoll: async (chatId: string | number, question: string, _options: unknown, extra: Record<string, unknown> = {}) =>
        ({ ...record('poll', chatId, question, extra), poll: { id: `poll-${nextMessageId}` } }),
      setMyCommands: async (commands: readonly BotCommand[], options?: CommandMenu['options']) => {
        fake.menus.push({ commands, options })
        return true
      },
      answerCallbackQuery: async (id: string, { text }: { text?: string } = {}) => {
        fake.acknowledged.push(id)
        if (text) fake.toasts.push(text)
        return true
      },
      editMessageReplyMarkup: async (chatId: string | number, messageId: number, { reply_markup }: { reply_markup: unknown }) => {
        fake.buttonEdits.push({ chatId: String(chatId), messageId, markup: reply_markup })
        return true
      },
      pinChatMessage: async (_chatId: string | number, messageId: number) => {
        fake.pins.push({ messageId, pinned: true })
        return true
      },
      unpinChatMessage: async (_chatId: string | number, messageId: number) => {
        fake.pins.push({ messageId, pinned: false })
        return true
      },
      editMessageText: async (chatId: string | number, messageId: number, text: string, options: Record<string, unknown> = {}) => {
        fake.edits.push({ chatId: String(chatId), messageId, text, options })
        return true
      },
      sendMessageEphemeralForCallback: async (_tapId: string, text: string, { reply_markup }: { reply_markup?: unknown } = {}) => {
        fake.whispers.push({ to: 'tap', text, markup: reply_markup })
        return { message_id: 0 }
      },
      editEphemeralMessageText: async (_chatId: string | number, _userId: number, ephemeralId: number, text: string, { reply_markup }: { reply_markup?: unknown } = {}) => {
        fake.whispers.push({ to: ephemeralId, text, markup: reply_markup })
        return true
      }
    },

    on,

    /** Taps a button carrying `data` on a message the bot sent. */
    tap: async (data: string, origin: TapOrigin) => {
      const { topicId, messageId, ephemeralId, userId = 1 } = origin
      const message = {
        message_id: messageId,
        date: 1,
        chat: chatOf(origin),
        message_thread_id: topicId,
        is_topic_message: topicId !== undefined,
        ephemeral_message_id: ephemeralId
      } satisfies Message
      const from = { id: userId, is_bot: false, first_name: 'Player' } as const
      for (const handler of tapHandlers) await handler({ callbackQuery: { id: `tap-${nextMessageId++}`, data, message, from } })
    },

    /** Types `text` in a chat. Like grammY, each middleware runs only when the previous one calls `next`. */
    command: async (text: string, origin: CommandOrigin) => {
      const { topicId } = origin
      const msg = {
        message_id: nextMessageId++,
        date: 0,
        text,
        chat: chatOf(origin),
        from: { id: 1, is_bot: false, first_name: 'Player' },
        message_thread_id: topicId,
        is_topic_message: topicId !== undefined
      } satisfies Message
      const runFrom = async (index: number): Promise<void> => {
        await middlewares[index]?.({ msg, me: { username: BOT_USERNAME } }, () => runFrom(index + 1))
      }
      await runFrom(0)
    }
  }

  // The library boundary: the fake implements only the Bot API methods the code under test calls
  return fake as typeof fake & Bot
}
