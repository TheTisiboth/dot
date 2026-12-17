import './helpers/testEnv'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Api } from 'telegram'
import { type MtprotoClient, MtprotoConnection } from '#adapters/mtproto/client'
import { History } from '#adapters/mtproto/history'
import { quizArchive } from '#adapters/mtproto/quizArchive'
import { quizTag } from '#quiz/domain/tag'
import { quizPosts } from '#adapters/db/quizPosts'
import { importQuizHistory } from '#quiz/application/importHistory'
import { migratedDatabase } from './helpers/database'

const poll = (text: string): Api.MessageMediaPoll =>
  new Api.MessageMediaPoll({
    poll: new Api.Poll({ id: 1 as never, question: new Api.TextWithEntities({ text, entities: [] }), answers: [] }),
    results: new Api.PollResults({})
  })

const message = (id: number, fields: { media?: Api.TypeMessageMedia; message?: string }): Api.Message =>
  new Api.Message({ id, date: 1_800_000_000, ...fields })

/** A reader over a stand-in of messages.search answering `messages` as a single page; records the chat and topic searched. */
const readerReturning = (messages: Api.Message[]) => {
  const searches: Array<{ peer: unknown; topMsgId: unknown }> = []
  const client = {
    connected: true,
    connect: async () => undefined,
    getDialogs: async () => [],
    getInputEntity: async (target: unknown) => target,
    invoke: async ({ peer, topMsgId }: Api.messages.Search) => {
      searches.push({ peer, topMsgId })
      return { messages: searches.length === 1 ? messages : [] }
    }
  }
  const bot = { getMe: async () => ({ username: 'dot_bot' }) as never }
  // The library boundary: the fake implements only the GramJS methods the reader calls
  return { reader: quizArchive(new History(bot, new MtprotoConnection(client as unknown as MtprotoClient))), searches }
}

test('only the tagged polls among the bot messages are quizzes, newest first, read in the chat\'s own topic', async () => {
  const { reader, searches } = readerReturning([
    message(5, { media: poll(`🟢 Easy${quizTag('r1_01')}\n\nQ?`) }),
    message(4, { message: `🟢 Easy${quizTag('long_text')}\n\nlong question` }),
    message(3, { media: poll('A poll without a tag') }),
    message(2, { message: 'An answer post' }),
    message(1, { media: poll(`🟡 Medium${quizTag('sig_01')}\n\nQ?`) })
  ])

  assert.deepEqual((await reader.getPostedQuizzes({ chatId: '-400', threadId: 7 })).map(({ questionId }) => questionId), ['r1_01', 'sig_01'])
  assert.deepEqual(searches[0], { peer: -400, topMsgId: 7 })
})

const quizPoll = (id: number, questionId: string, fields: { replyToMsgId?: number } = {}): Api.Message =>
  new Api.Message({
    id,
    date: 1_800_000_000,
    media: poll(`🟢 Easy${quizTag(questionId)}\n\nQ?`),
    ...(fields.replyToMsgId && { replyTo: new Api.MessageReplyHeader({ replyToMsgId: fields.replyToMsgId }) })
  })

test('posted quizzes: every quiz poll of the chat, each with its answer\'s time once the bot replied', async () => {
  const answer = new Api.Message({ id: 4, date: 1_800_000_600, replyTo: new Api.MessageReplyHeader({ replyToMsgId: 3 }) })
  const { reader } = readerReturning([quizPoll(5, 'r1_02'), answer, quizPoll(3, 'r1_01'), message(2, { message: 'A training post' })])

  const posted = await reader.getPostedQuizzes({ chatId: '-400' })

  assert.deepEqual(posted.map(({ messageId, questionId, answeredAt }) => ({ messageId, questionId, answered: answeredAt !== undefined })), [
    { messageId: 5, questionId: 'r1_02', answered: false },
    { messageId: 3, questionId: 'r1_01', answered: true }
  ])
  assert.ok(posted[1].answeredAt! > posted[1].postedAt)
})

test('after the import, the database answers as the chat did: what was asked, and the latest quiz', async t => {
  t.mock.method(console, 'log', () => undefined)
  const answer = new Api.Message({ id: 4, date: 1_800_000_600, replyTo: new Api.MessageReplyHeader({ replyToMsgId: 3 }) })
  const chatMessages = [quizPoll(7, 'r1_01'), quizPoll(5, 'r1_02'), answer, quizPoll(3, 'r1_01'), message(2, { message: 'A training post' })]
  const chat = { chatId: '-400', threadId: 7 }
  const stored = quizPosts(await migratedDatabase())

  await importQuizHistory(chat, readerReturning(chatMessages).reader, stored)

  assert.deepEqual(await stored.getAskedQuizIds(chat), ['r1_01', 'r1_02', 'r1_01'])
  assert.deepEqual(await stored.getLatestQuiz(chat), { messageId: 7, questionId: 'r1_01', postedAt: new Date(1_800_000_000_000), answered: false })
})
