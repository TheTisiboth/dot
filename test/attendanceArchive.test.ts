import './helpers/testEnv'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Api, helpers } from 'telegram'
import type { Api as BotApi } from 'grammy'
import { type MtprotoClient, MtprotoConnection } from '#adapters/mtproto/client'
import { History } from '#adapters/mtproto/history'
import { attendanceArchive } from '#adapters/mtproto/attendanceArchive'
import { MARKERS } from '#training/domain/markers'
import { EMOJIS } from '#shared/emojis'
import { HOUR_MS } from './helpers/clock'
import { beforeTraining } from './fixtures/dates'

interface Line { id: number; at: Date; text: string; fromBot?: boolean; replyTo?: number; thumbsUp?: number; reactors?: Api.TypePeer[] }

const BOT = 'bot-peer'
const POST_ID = 1
const TEAM = { chatId: '-100' }
const unixSeconds = (date: Date) => Math.floor(date.getTime() / 1000)

const asMessage = ({ id, at, text, replyTo, thumbsUp }: Line): Api.Message =>
  new Api.Message({
    id,
    date: unixSeconds(at),
    message: text,
    ...(replyTo && { replyTo: new Api.MessageReplyHeader({ replyToMsgId: replyTo }) }),
    ...(thumbsUp && { reactions: new Api.MessageReactions({ results: [new Api.ReactionCount({ reaction: new Api.ReactionEmoji({ emoticon: EMOJIS.THUMBS_UP }), count: thumbsUp })] }) })
  })

/** A page of a message's 👍, as Telegram lists them: by offset, saying where the next page starts. */
const reactionsPage = (lines: Line[], { id, offset, limit, reaction }: Api.messages.GetMessageReactionsList) => {
  const start = Number(offset ?? 0)
  const reactors = lines.find(line => line.id === id)?.reactors ?? []
  return { reactions: reactors.slice(start, start + limit).map(peerId => ({ peerId, reaction })), nextOffset: start + limit < reactors.length ? String(start + limit) : undefined }
}

/** A chat history behind a stand-in of messages.search: sender filter, newest first, paged by offset id. */
const archiveOver = (lines: Line[], getMe: BotApi['getMe'] = async () => ({ username: 'dot_bot' }) as never) => {
  const client = {
    connected: true,
    connect: async () => undefined,
    getDialogs: async () => [],
    getInputEntity: async (target: unknown) => typeof target === 'string' ? BOT : 'chat-peer',
    invoke: async (request: Api.messages.Search | Api.messages.GetMessageReactionsList) => {
      if (request instanceof Api.messages.GetMessageReactionsList) return reactionsPage(lines, request)
      const messages = lines
        .filter(line => request.fromId !== BOT || line.fromBot)
        .filter(line => request.offsetId === 0 || line.id < request.offsetId)
        .sort((a, b) => b.id - a.id)
        .slice(0, request.limit)
        .map(asMessage)
      return { messages }
    }
  }
  // The library boundary: the fake implements only the GramJS methods the archive calls
  return attendanceArchive(new History({ getMe }, new MtprotoConnection(client as unknown as MtprotoClient)))
}

const trainingPost: Line = { id: POST_ID, at: beforeTraining(24 * HOUR_MS), text: `Training tomorrow ${EMOJIS.THUMBS_UP}`, fromBot: true }

/** 150 messages from the team after the post, some with a 👍 of their own. */
const chatter = (fromId: number, at: Date): Line[] =>
  Array.from({ length: 150 }, (_, i) => ({ id: fromId + i, at, text: `${EMOJIS.THUMBS_UP} me too` }))

test('a failed bot username lookup is retried on the next search', async () => {
  let attempts = 0
  const archive = archiveOver([trainingPost], async () => {
    attempts++
    if (attempts === 1) throw new Error('Bot API down')
    return { username: 'dot_bot' } as never
  })

  await assert.rejects(archive.getAnnouncements(TEAM), /Bot API down/)
  assert.deepEqual((await archive.getAnnouncements(TEAM)).map(({ messageId }) => messageId), [POST_ID])
  assert.equal(attempts, 2)
})

test('the archive reads every announcement with its 👍 from the whole chat', async () => {
  const older = { ...trainingPost, id: 2, at: beforeTraining(8 * 24 * HOUR_MS), thumbsUp: 7 }
  const keyRequest = { id: 3, at: beforeTraining(24 * HOUR_MS), text: `${MARKERS.KEY} Who brings the key? ${EMOJIS.THUMBS_UP} ${EMOJIS.CRYING}`, fromBot: true }
  const reply = { id: 4, at: beforeTraining(3 * HOUR_MS), text: `Reminder ${EMOJIS.THUMBS_UP}`, fromBot: true, replyTo: POST_ID }
  const latest = { ...trainingPost, id: 300, thumbsUp: 9 }
  const archive = archiveOver([older, keyRequest, reply, ...chatter(5, beforeTraining(20 * HOUR_MS)), latest])

  assert.deepEqual(await archive.getAnnouncements(TEAM), [{ messageId: 300, sentAt: latest.at, thumbsUp: 9 }, { messageId: 2, sentAt: older.at, thumbsUp: 7 }])
})

test('the archive names everyone who gave 👍 as the Bot API does, past the first page, an anonymous admin as the group', async () => {
  const players = Array.from({ length: 150 }, (_, i) => new Api.PeerUser({ userId: helpers.returnBigInt(1000 + i) }))
  const archive = archiveOver([{ ...trainingPost, reactors: [...players, new Api.PeerChannel({ channelId: helpers.returnBigInt(42) })] }])

  assert.deepEqual(await archive.getThumbsUpActors(TEAM, POST_ID), [...players.map((_, i) => `user:${1000 + i}`), 'chat:-10042'])
})
