import { POST_NAMES } from '#training/application/messages'
import { type SentPost, type TrainingStore } from '#training/ports'
import { type ChatTarget } from '#shared/chat'
import { log } from '#shared/logger'

/** Writes the row of a post just sent. Never throws: the post is out, and a failed part would be sent again. */
export const recordSent = async (store: Pick<TrainingStore, 'recordSent'>, chat: ChatTarget, sent: SentPost): Promise<void> => {
  try {
    await store.recordSent(chat, sent)
  } catch (error) {
    log.error(`Recording the ${POST_NAMES[sent.post].toLowerCase()} in the database`, error)
  }
}
