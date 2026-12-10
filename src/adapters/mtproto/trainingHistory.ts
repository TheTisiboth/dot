import { type History, isRealReply, reactionCount, repliesTo, sentAt } from './history'
import { EMOJIS } from '#shared/emojis'
import { hoursBefore } from '#shared/time'
import { CANCELLATION_SIGNATURE, CHANGE_NOTICE_SIGNATURE, isKeyRequest } from '#training/domain/markers'
import { type TrainingHistory } from '#training/ports'

// How far back to look for the training post. The cron posts it ~24h before training, but a
// manually triggered one can land earlier, so leave room. Messages come back newest-first, so
// an older training post caught by a wide window never wins over the current one.
const ANNOUNCEMENT_LOOKBACK_HOURS = 48

/** The training history, read off the messages the bot sent. */
export const trainingHistory = (history: History): TrainingHistory => ({
  async getThumbsUpCount(chat, messageId) {
    const [message] = await history.messagesByIds(chat, [messageId])
    return message ? reactionCount(message, EMOJIS.THUMBS_UP) : 0
  },

  /**
   * Recovers the training post after a restart, when its id is no longer in memory.
   * It is the bot's most recent standalone message carrying a 👍 in the run-up to the training -
   * command replies never contain one, so they cannot be mistaken for it. The key request, posted
   * right after it, also carries a 👍 and is skipped explicitly.
   */
  async findAnnouncement(chat, trainingAt) {
    const windowStart = hoursBefore(trainingAt, ANNOUNCEMENT_LOOKBACK_HOURS)
    const messages = await history.searchBotMessages(chat, { isRecent: message => sentAt(message) >= windowStart })

    const announcement = messages.find(message =>
      !isRealReply(message, chat.threadId)
      && message.message?.includes(EMOJIS.THUMBS_UP)
      && !isKeyRequest(message.message)
      && sentAt(message) <= trainingAt
    )

    return announcement?.id
  },

  /**
   * The attendance reminder is the bot's reply to the announcement.
   *
   * Matched structurally rather than on a text marker: the training post is LLM-generated and the
   * model does not reliably respect the prompt's emoji allowlist, so it can open with the very emoji
   * we use as a marker - which would make the post look like an attendance reminder that had already been sent.
   */
  async hasAttendanceReminder(chat, announcementId) {
    // A reply is newer than the message it replies to, and message ids grow with time
    const messages = await history.searchBotMessages(chat, { isRecent: message => message.id > announcementId })

    return messages.some(message => repliesTo(message, announcementId) && !message.message?.includes(CHANGE_NOTICE_SIGNATURE))
  },

  /** Found by its signature: the cancellation notice is template-only. */
  async hasCancellationNotice(chat, since) {
    const messages = await history.searchBotMessages(chat, { isRecent: message => sentAt(message) >= since })

    return messages.some(message => message.message?.includes(CANCELLATION_SIGNATURE))
  }
})
