import { Api, utils } from 'telegram'
import { type History, isRealReply, reactionCount, repliesTo, sentAt } from './history'
import { EMOJIS } from '#shared/emojis'
import { hoursBefore } from '#shared/time'
import { CANCELLATION_SIGNATURE, CHANGE_NOTICE_SIGNATURE, isKeyRequest } from '#training/domain/markers'
import { memberActor } from '#training/domain/reaction'
import { type AttendanceArchive, type TrainingHistory } from '#training/ports'
import { type ChatTarget } from '#shared/chat'

// How far back to look for the training post. The cron posts it ~24h before training, but a
// manually triggered one can land earlier, so leave room. Messages come back newest-first, so
// an older training post caught by a wide window never wins over the current one.
const ANNOUNCEMENT_LOOKBACK_HOURS = 48

/**
 * An announcement is the bot's standalone message carrying a 👍: command replies never contain one,
 * so they cannot be mistaken for it. The key request, posted right after it, also carries a 👍 and is
 * skipped explicitly.
 */
const isAnnouncement = (chat: ChatTarget) => (message: Api.Message): boolean =>
  !isRealReply(message, chat.threadId) && !!message.message?.includes(EMOJIS.THUMBS_UP) && !isKeyRequest(message.message)

/** The training history, read off the messages the bot sent. */
export const trainingHistory = (history: History): TrainingHistory => ({
  async getThumbsUpCount(chat, messageId) {
    const [message] = await history.messagesByIds(chat, [messageId])
    return message ? reactionCount(message, EMOJIS.THUMBS_UP) : 0
  },

  /** Recovers the training post after a restart, when its id is no longer in memory: the bot's most recent announcement in the run-up to the training. */
  async findAnnouncement(chat, trainingAt) {
    const windowStart = hoursBefore(trainingAt, ANNOUNCEMENT_LOOKBACK_HOURS)
    const messages = await history.searchBotMessages(chat, { isRecent: message => sentAt(message) >= windowStart })

    const announcement = messages.find(message => isAnnouncement(chat)(message) && sentAt(message) <= trainingAt)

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

/** As the Bot API names the same actors: an anonymous admin reacts as the group. */
const actorOf = (peer: Api.TypePeer): string => peer instanceof Api.PeerUser ? memberActor(String(peer.userId)) : `chat:${utils.getPeerId(peer)}`

/** The whole chat read back, to fill what the attendance history lacks. */
export const attendanceArchive = (history: History): AttendanceArchive => ({
  async getAnnouncements(chat) {
    const messages = await history.searchBotMessages(chat)
    return messages.filter(isAnnouncement(chat)).map(message => ({ messageId: message.id, sentAt: sentAt(message), thumbsUp: reactionCount(message, EMOJIS.THUMBS_UP) }))
  },

  async getThumbsUpActors(chat, messageId) {
    return (await history.reactors(chat, messageId, EMOJIS.THUMBS_UP)).map(actorOf)
  }
})
