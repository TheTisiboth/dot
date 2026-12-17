import { type Bot } from 'grammy'
import type { MessageReactionUpdated } from 'grammy/types'
import { type ReactionUpdate, memberActor } from '#training/domain/reaction'

/** The update's reactions as emojis, when it is about `chatId`; custom and paid reactions are no emoji. */
export const reactionUpdateOf = ({ chat, message_id, user, actor_chat, new_reaction }: MessageReactionUpdated, chatId: string): ReactionUpdate | undefined => {
  if (String(chat.id) !== chatId) return undefined
  const actor = user ? memberActor(user.id) : `chat:${actor_chat?.id}`
  return { messageId: message_id, actor, emojis: new_reaction.flatMap(reaction => reaction.type === 'emoji' ? [reaction.emoji] : []) }
}

/** Hands each reaction in the team chat to `onReaction`. Telegram sends them only while the bot is an admin there; message text is never read. */
export const routeReactions = (bot: Bot, teamChatId: string, onReaction: (update: ReactionUpdate) => Promise<void>): void => {
  bot.on('message_reaction', async ctx => {
    const update = reactionUpdateOf(ctx.messageReaction, teamChatId)
    if (update) await onReaction(update)
  })
}
