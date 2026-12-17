import { Api, utils } from 'telegram'
import { type History, isRealReply, reactionCount, sentAt } from './history'
import { EMOJIS } from '#shared/emojis'
import { isKeyRequest } from '#training/domain/markers'
import { memberActor } from '#training/domain/reaction'
import { type AttendanceArchive } from '#training/ports'
import { type ChatTarget } from '#shared/chat'

/**
 * An announcement is the bot's standalone message carrying a 👍: command replies never contain one,
 * so they cannot be mistaken for it. The key request, posted right after it, also carries a 👍 and is
 * skipped explicitly.
 */
const isAnnouncement = (chat: ChatTarget) => (message: Api.Message): boolean =>
  !isRealReply(message, chat.threadId) && !!message.message?.includes(EMOJIS.THUMBS_UP) && !isKeyRequest(message.message)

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
