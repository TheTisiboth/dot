import './helpers/testEnv'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Api, helpers } from 'telegram'
import type { Api as BotApi } from 'grammy'
import { type MtprotoClient, MtprotoConnection } from '#adapters/mtproto/client'
import { History } from '#adapters/mtproto/history'
import { attendanceArchive, trainingHistory } from '#adapters/mtproto/trainingHistory'
import { CANCELLATION_SIGNATURE, CHANGE_NOTICE_SIGNATURE, MARKERS } from '#training/domain/markers'
import { EMOJIS } from '#shared/emojis'
import { HOUR_MS } from './helpers/clock'
import { SUMMER_TRAINING, beforeTraining } from './fixtures/dates'

interface Line { id: number; at: Date; text: string; fromBot?: boolean; replyTo?: number; thumbsUp?: number; reactors?: Api.TypePeer[] }

const BOT = 'bot-peer'
const POST_ID = 1
const TEAM = { chatId: '-100' }
const TRAINERS = { chatId: '-200' }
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
const readerOver = (lines: Line[], getMe: BotApi['getMe'] = async () => ({ username: 'dot_bot' }) as never) => {
  const searches: number[] = []
  const client = {
    connected: true,
    connect: async () => undefined,
    getDialogs: async () => [],
    getInputEntity: async (target: unknown) => typeof target === 'string' ? BOT : 'chat-peer',
    invoke: async (request: Api.messages.Search | Api.messages.GetMessageReactionsList) => {
      if (request instanceof Api.messages.GetMessageReactionsList) return reactionsPage(lines, request)
      searches.push(request.offsetId)
      const messages = lines
        .filter(line => request.fromId !== BOT || line.fromBot)
        .filter(line => request.offsetId === 0 || line.id < request.offsetId)
        .sort((a, b) => b.id - a.id)
        .slice(0, request.limit)
        .map(asMessage)
      return { messages }
    }
  }
  // The library boundary: the fake implements only the GramJS methods the reader calls
  const history = new History({ getMe }, new MtprotoConnection(client as unknown as MtprotoClient))
  return { reader: trainingHistory(history), archive: attendanceArchive(history), searches }
}

const trainingPost: Line = { id: POST_ID, at: beforeTraining(24 * HOUR_MS), text: `Training tomorrow ${EMOJIS.THUMBS_UP}`, fromBot: true }

/** 150 messages from the team after the post, some with a 👍 of their own. */
const chatter = (fromId: number, at: Date): Line[] =>
  Array.from({ length: 150 }, (_, i) => ({ id: fromId + i, at, text: `${EMOJIS.THUMBS_UP} me too` }))

test('the training post is found behind 150 messages from other people', async () => {
  const { reader } = readerOver([trainingPost, ...chatter(2, beforeTraining(20 * HOUR_MS))])

  assert.equal(await reader.findAnnouncement(TEAM, SUMMER_TRAINING.at), POST_ID)
})

test('the key request posted after the training post is not taken for it', async () => {
  const keyRequest = { id: 2, at: beforeTraining(24 * HOUR_MS), text: `${MARKERS.KEY} Who has the key? ${EMOJIS.CRYING} ${EMOJIS.THUMBS_UP}`, fromBot: true }
  const { reader } = readerOver([trainingPost, keyRequest])

  assert.equal(await reader.findAnnouncement(TEAM, SUMMER_TRAINING.at), POST_ID)
})

test('a bot reply carrying a 👍 is not taken for the training post', async () => {
  const reply = { id: 3, at: beforeTraining(3 * HOUR_MS), text: `Only 2 ${EMOJIS.THUMBS_UP}`, fromBot: true, replyTo: POST_ID }
  const { reader } = readerOver([trainingPost, reply])

  assert.equal(await reader.findAnnouncement(TEAM, SUMMER_TRAINING.at), POST_ID)
})

test('a training post from before the lookback window is not taken, and older pages are not read', async () => {
  const older = Array.from({ length: 250 }, (_, i) => ({ id: i + 1, at: beforeTraining(7 * 24 * HOUR_MS), text: EMOJIS.THUMBS_UP, fromBot: true }))
  const { reader, searches } = readerOver(older)

  assert.equal(await reader.findAnnouncement(TEAM, SUMMER_TRAINING.at), undefined)
  assert.equal(searches.length, 1)
})

test('the reminder reply is found behind 150 messages from other people, so it is sent once', async () => {
  const lines = [trainingPost, ...chatter(2, beforeTraining(20 * HOUR_MS))]
  const { reader } = readerOver(lines)
  assert.equal(await reader.hasAttendanceReminder(TEAM, POST_ID), false)

  lines.push({ id: 200, at: beforeTraining(3 * HOUR_MS), text: 'reminder', fromBot: true, replyTo: POST_ID }, ...chatter(201, beforeTraining(2 * HOUR_MS)))
  assert.equal(await reader.hasAttendanceReminder(TEAM, POST_ID), true)
})

test('a change notice replying to the announcement is not taken for the reminder', async () => {
  const notice = { id: 200, at: beforeTraining(5 * HOUR_MS), text: `${MARKERS.CANCELLATION} ${CHANGE_NOTICE_SIGNATURE} cancelled.`, fromBot: true, replyTo: POST_ID }
  const { reader } = readerOver([trainingPost, notice])

  assert.equal(await reader.hasAttendanceReminder(TEAM, POST_ID), false)
})

test('the cancellation is found behind 150 messages, only when sent after `since`', async () => {
  const since = beforeTraining(2 * HOUR_MS)
  const cancellation = (at: Date): Line => ({ id: 1, at, text: `${CANCELLATION_SIGNATURE} …`, fromBot: true })

  const recent = readerOver([cancellation(beforeTraining(HOUR_MS)), ...chatter(2, beforeTraining(HOUR_MS / 2))]).reader
  assert.equal(await recent.hasCancellationNotice(TRAINERS, since), true)

  const stale = readerOver([cancellation(beforeTraining(7 * 24 * HOUR_MS))]).reader
  assert.equal(await stale.hasCancellationNotice(TRAINERS, since), false)
})

test('a failed bot username lookup is retried on the next search', async () => {
  let attempts = 0
  const { reader } = readerOver([trainingPost], async () => {
    attempts++
    if (attempts === 1) throw new Error('Bot API down')
    return { username: 'dot_bot' } as never
  })

  await assert.rejects(reader.findAnnouncement(TEAM, SUMMER_TRAINING.at), /Bot API down/)
  assert.equal(await reader.findAnnouncement(TEAM, SUMMER_TRAINING.at), POST_ID)
  assert.equal(attempts, 2)
})

test('the archive reads every announcement with its 👍 from the whole chat', async () => {
  const older = { ...trainingPost, id: 2, at: beforeTraining(8 * 24 * HOUR_MS), thumbsUp: 7 }
  const keyRequest = { id: 3, at: beforeTraining(24 * HOUR_MS), text: `${MARKERS.KEY} Who brings the key? ${EMOJIS.THUMBS_UP} ${EMOJIS.CRYING}`, fromBot: true }
  const reply = { id: 4, at: beforeTraining(3 * HOUR_MS), text: `Reminder ${EMOJIS.THUMBS_UP}`, fromBot: true, replyTo: POST_ID }
  const latest = { ...trainingPost, id: 300, thumbsUp: 9 }
  const { archive } = readerOver([older, keyRequest, reply, ...chatter(5, beforeTraining(20 * HOUR_MS)), latest])

  assert.deepEqual(await archive.getAnnouncements(TEAM), [{ messageId: 300, sentAt: latest.at, thumbsUp: 9 }, { messageId: 2, sentAt: older.at, thumbsUp: 7 }])
})

test('the archive names everyone who gave 👍 as the Bot API does, past the first page, an anonymous admin as the group', async () => {
  const players = Array.from({ length: 150 }, (_, i) => new Api.PeerUser({ userId: helpers.returnBigInt(1000 + i) }))
  const { archive } = readerOver([{ ...trainingPost, reactors: [...players, new Api.PeerChannel({ channelId: helpers.returnBigInt(42) })] }])

  assert.deepEqual(await archive.getThumbsUpActors(TEAM, POST_ID), [...players.map((_, i) => `user:${1000 + i}`), 'chat:-10042'])
})
