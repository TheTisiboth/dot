import { type ReactionUpdate } from '#training/domain/reaction'
import { type TrainingStore } from '#training/ports'
import { type ChatTarget } from '#shared/chat'
import { EMOJIS } from '#shared/emojis'
import { log } from '#shared/logger'

/**
 * Keeps whether a member's reaction to a team chat message holds 👍: the whole new list each time, so a repeated update changes nothing.
 * Never throws: a failed write is logged as one, and that reaction stays out of the count.
 */
export const recordReaction = async (store: Pick<TrainingStore, 'recordReaction'>, chat: ChatTarget, { messageId, actor, emojis }: ReactionUpdate): Promise<void> => {
  try {
    await store.recordReaction(chat, { messageId, actor, thumbsUp: emojis.includes(EMOJIS.THUMBS_UP) })
  } catch (error) {
    log.error(`Recording a reaction to message ${messageId} in the database`, error)
  }
}
