import type { Api, Bot } from 'grammy'
import type { CallbackQuery, InlineKeyboardMarkup, MaybeInaccessibleMessage, User } from 'grammy/types'
import { EMOJIS } from '#shared/emojis'
import { log } from '#shared/logger'
import { type ChatTarget } from '#shared/chat'

/** Answers in one chat: the Telegram sender, handed over by app.ts. */
interface Reply {
  /** HTML. */
  text: (html: string, options?: { buttons?: InlineKeyboardMarkup }) => Promise<unknown>;
  /** Plain text: for content that may hold HTML characters. */
  plain: (text: string) => Promise<unknown>;
}

export type ReplyIn = (chat: ChatTarget) => Reply

export interface CommandContext {
  /** The text after the command, trimmed; empty when there is none. */
  args: string;
  /** Where the command was typed. */
  chat: ChatTarget;
  /** Who typed it (or tapped), by name, when Telegram says. */
  sender?: string;
  /** Answers in the chat and topic the command came from. */
  reply: Reply;
  /** The commands that exist in this chat: the public ones, plus the admin ones in the admin chat. */
  commands: readonly Command[];
}

export interface ButtonContext extends Omit<CommandContext, 'args' | 'commands'> {
  /** The button's callback data after `<command name>:`. */
  data: string;
  /** Replaces the buttons of the tapped message. */
  setButtons: (buttons: InlineKeyboardMarkup) => Promise<unknown>;
}

interface PostButtonContext {
  /** The button's callback data after `<name>:`. */
  data: string;
  /** The Telegram id of the person who tapped. */
  userId: string;
  userName: string;
  /** A short plain text on top of their screen, which goes by itself; the tap takes one, before any whisper. */
  toast: (text: string) => Promise<unknown>;
  /** Answers in HTML that only they see, wherever the button is; the answer to a tap on such an answer replaces it. */
  whisper: (html: string, buttons?: InlineKeyboardMarkup) => Promise<unknown>;
}

/** Buttons under a post of the bot, for anyone in its chat: no command, so neither in the menus nor in /help. */
export interface PostButtons {
  name: string;
  /** Taps on buttons whose callback data starts with `<name>:`. A failure is told to the person who tapped only. */
  onButton: (ctx: PostButtonContext) => Promise<unknown>;
}

/** One declaration per command: routing, admin guard, logging, error reply and menus all come from it. */
export interface Command {
  name: string;
  description: string;
  /** The arguments after the name, as /help shows them, e.g. `[id]`. */
  usage?: string;
  /** Exists in the admin chat only: elsewhere it is ignored silently. */
  adminOnly?: boolean;
  /** Runs in private chats only: elsewhere it is ignored silently, to keep groups quiet, and not listed in /help. Offered in the private chats' menu only. */
  privateOnly?: boolean;
  run: (ctx: CommandContext) => Promise<unknown>;
  /** Taps on buttons whose callback data starts with `<name>:`, guarded like the command itself. */
  onButton?: (ctx: ButtonContext) => Promise<unknown>;
}

const nameOf = ({ first_name: firstName, last_name: lastName }: User) => [firstName, lastName].filter(Boolean).join(' ')

// Telegram refuses a longer one
const TOAST_MAX_LENGTH = 200

const COMMAND = /^\/(\w+)(?:@(\w+))?(?:\s+(.*))?$/s

/** The command a whole message invokes, or undefined for plain text and commands addressed to another bot. */
export const parseCommand = (text: string, botUsername: string): { name: string; args: string } | undefined => {
  const [, name, target, args = ''] = COMMAND.exec(text) ?? []
  if (!name || (target && target.toLowerCase() !== botUsername.toLowerCase())) return undefined
  return { name: name.toLowerCase(), args: args.trim() }
}

/** Telegram's ephemeral messages: it keeps none of them, and takes the first answer within 15 s of the tap. */
const whisperer = (api: Api, { id, from, message }: CallbackQuery): PostButtonContext['whisper'] => async (html, buttons) => {
  const options = { parse_mode: 'HTML', ...(buttons && { reply_markup: buttons }) } as const
  return message?.ephemeral_message_id === undefined
    ? await api.sendMessageEphemeralForCallback(id, html, options)
    : await api.editEphemeralMessageText(message.chat.id, from.id, message.ephemeral_message_id, html, options)
}

/** Sends each command to its handler, and each button tap to its command or post; any other message goes on to the next middleware. */
export const routeCommands = (bot: Bot, commands: readonly Command[], adminChatId: string, replyIn: ReplyIn, postButtons: readonly PostButtons[] = []): void => {
  bot.on('message:text', async (ctx, next) => {
    const parsed = parseCommand(ctx.msg.text, ctx.me.username ?? '')
    const command = parsed && commands.find(({ name }) => name === parsed.name)
    if (!parsed || !command) return next()

    const here = (String(ctx.msg.chat.id) === adminChatId ? commands : publicOnly(commands))
      .filter(({ privateOnly }) => !privateOnly || ctx.msg.chat.type === 'private')
    await guarded(replyIn, command, ctx.msg, ctx.msg.from, adminChatId, `/${command.name}`, (chat, reply) =>
      command.run({ args: parsed.args, chat, reply, commands: here, sender: ctx.msg.from && nameOf(ctx.msg.from) }))
  })

  bot.on('callback_query:data', async (ctx) => {
    const { id, data, message, from } = ctx.callbackQuery
    let acknowledged = false
    /** Once: Telegram takes a single answer, which stops the button from spinning. */
    const acknowledge = async (text = '') => {
      if (acknowledged) return
      acknowledged = true
      await bot.api.answerCallbackQuery(id, { text: text.slice(0, TOAST_MAX_LENGTH) }).catch((error: unknown) => { log.error('Acknowledging a button tap', error) })
    }
    const [name = '', ...rest] = data.split(':')
    const buttonData = rest.join(':')
    const ofPost = postButtons.find(buttons => buttons.name === name)
    // Else first, whatever follows: the button would spin through a minutes-long LLM call
    if (!message || !ofPost) await acknowledge()

    if (!message) return
    if (ofPost) {
      const send = whisperer(bot.api, ctx.callbackQuery)
      const whisper: PostButtonContext['whisper'] = async (html, buttons) => {
        await acknowledge()
        return await send(html, buttons)
      }
      log.command(`${name} button ${buttonData}`, message.chat.id, from.username || from.id, message.message_thread_id)
      try {
        await ofPost.onButton({ data: buttonData, userId: String(from.id), userName: nameOf(from), toast: acknowledge, whisper })
      } catch (error) {
        log.error(`${name} button ${buttonData}`, error)
        await whisper(`${EMOJIS.CROSS_MARK} Sorry, that failed. Please try again later.`)
      } finally {
        await acknowledge()
      }
      return
    }

    const command = commands.find(command => command.name === name)
    const onButton = command?.onButton
    if (!command || !onButton) return

    const setButtons = (buttons: InlineKeyboardMarkup) => bot.api.editMessageReplyMarkup(message.chat.id, message.message_id, { reply_markup: buttons })
    await guarded(replyIn, command, message, from, adminChatId, `/${name} button ${buttonData}`, (chat, reply) =>
      onButton({ data: buttonData, chat, reply, setButtons, sender: nameOf(from) }))
  })
}

/** The admin guard, logging and error reply every command and button tap goes through. */
const guarded = async (
  replyIn: ReplyIn, { name, adminOnly, privateOnly }: Command, msg: MaybeInaccessibleMessage, from: User | undefined, adminChatId: string,
  label: string, handle: (chat: ChatTarget, reply: Reply) => Promise<unknown>
): Promise<void> => {
  const user = from?.username || from?.id
  if (adminOnly && String(msg.chat.id) !== adminChatId) {
    log.auth(`Non-admin attempted ${label}`, user, msg.chat.id)
    return
  }

  if (privateOnly && msg.chat.type !== 'private') return

  log.command(label, msg.chat.id, user, msg.message_thread_id)
  const chat = originOf(msg)
  const reply = replyIn(chat)

  try {
    await handle(chat, reply)
  } catch (error) {
    log.error(label, error)
    // The cause stays in the log: exception text means nothing to a player and can leak internals
    await reply.plain(`${EMOJIS.CROSS_MARK} Sorry, /${name} failed. ${adminOnly ? 'The log has the details.' : 'Please try again later.'}`)
  }
}

/** Outside forum topics message_thread_id points at a reply thread, not a topic: answer in the chat then. */
const originOf = (msg: MaybeInaccessibleMessage): ChatTarget => ({
  chatId: String(msg.chat.id),
  threadId: msg.is_topic_message ? msg.message_thread_id : undefined
})

/** Telegram's command menus: public commands everywhere (private-only ones in private chats), all of them in the admin chat. */
export const publishCommandMenus = async (api: Api, commands: readonly Command[], adminChatId: string): Promise<void> => {
  const menu = (list: readonly Command[]) => list.map(({ name, description }) => ({ command: name, description }))

  await api.setMyCommands(menu(publicOnly(commands).filter(({ privateOnly }) => !privateOnly)))
  await api.setMyCommands(menu(commands), { scope: { type: 'chat', chat_id: Number(adminChatId) } })
  await api.setMyCommands(menu(publicOnly(commands)), { scope: { type: 'all_private_chats' } })
}

const publicOnly = (commands: readonly Command[]) => commands.filter(({ adminOnly }) => !adminOnly)

/** One line per command with its usage, the admin ones under their own heading. */
export const commandList = (commands: readonly Command[]): string => {
  const line = ({ name, usage, description }: Command) => `/${usage ? `${name} ${usage}` : name} - ${description}`
  const admin = commands.filter(({ adminOnly }) => adminOnly)
  const adminSection = admin.length ? ['', 'Admin only:', ...admin.map(line)] : []
  return [...publicOnly(commands).map(line), ...adminSection].join('\n')
}
