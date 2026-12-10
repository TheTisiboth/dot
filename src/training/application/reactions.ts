import { type ReactionUpdate } from '#training/domain/reaction'
import { type TrainingStore } from '#training/ports'
import { type ChatTarget } from '#shared/chat'
import { EMOJIS } from '#shared/emojis'

/** Keeps whether a member's reaction to a team chat message holds 👍: the whole new list each time, so a repeated update changes nothing. */
export const recordReaction = async (store: Pick<TrainingStore, 'recordReaction'>, chat: ChatTarget, { messageId, actor, emojis }: ReactionUpdate): Promise<void> => {
  await store.recordReaction(chat, { messageId, actor, thumbsUp: emojis.includes(EMOJIS.THUMBS_UP) })
}
