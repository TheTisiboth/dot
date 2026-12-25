import '#test/helpers/testEnv'
import { mock, test } from 'node:test'
import assert from 'node:assert/strict'
import type { MessageReactionUpdated } from 'grammy/types'
import { reactionUpdateOf } from '#adapters/telegram/reactions'
import { recordReaction } from '#training/application/reactions'
import { sentPosts } from '#adapters/db/sentPosts'
import { EMOJIS } from '#shared/emojis'
import { migratedDatabase } from '#test/helpers/database'

const TEAM = { chatId: '-100', threadId: 3 }
const TRAINING = new Date(Date.UTC(2026, 11, 10, 19))
const POST_ID = 10

const update = (fields: Partial<MessageReactionUpdated>): MessageReactionUpdated => ({
  chat: { id: -100, type: 'supergroup', title: 'Team' },
  message_id: POST_ID,
  date: 1,
  old_reaction: [],
  new_reaction: [{ type: 'emoji', emoji: '👍' }],
  ...fields
})

test('an update maps to its actor and emojis; another chat\'s is ignored', () => {
  const user = { id: 42, is_bot: false, first_name: 'Player' }
  assert.deepEqual(reactionUpdateOf(update({ user, new_reaction: [{ type: 'emoji', emoji: '👍' }, { type: 'custom_emoji', custom_emoji_id: 'x' }] }), '-100'),
    { messageId: POST_ID, actor: 'user:42', emojis: ['👍'] })
  assert.equal(reactionUpdateOf(update({ user, chat: { id: -999, type: 'supergroup', title: 'Other' } }), '-100'), undefined)
})

test('an anonymous admin reacts as the group', () => {
  assert.equal(reactionUpdateOf(update({ actor_chat: { id: -100, type: 'supergroup', title: 'Team' } }), '-100')?.actor, 'chat:-100')
})

const announced = async () => {
  const database = await migratedDatabase()
  const store = sentPosts(database)
  await store.recordSent(TEAM, { trainingAt: TRAINING, post: 'announcement', messageId: POST_ID, sentAt: new Date(TRAINING.getTime() - 24 * 3600_000) })
  const react = (actor: string, ...emojis: string[]) => recordReaction(store, TEAM, { messageId: POST_ID, actor, emojis })
  return { database, store, react, count: () => store.getThumbsUpCount(TEAM, POST_ID) }
}

test('the 👍 count follows each member\'s latest reaction: added, changed, removed, repeated', async () => {
  const { react, count } = await announced()

  await react('user:1', EMOJIS.THUMBS_UP)
  await react('user:2', '🔥', EMOJIS.THUMBS_UP)
  await react('chat:-100', EMOJIS.THUMBS_UP)
  assert.equal(await count(), 3)

  await react('user:2', '🔥')
  await react('user:1', EMOJIS.THUMBS_UP)
  assert.equal(await count(), 2)

  await react('user:1')
  assert.equal(await count(), 1)
})

test('a reaction to a message that is no training post is not kept', async () => {
  const { database, store } = await announced()
  await recordReaction(store, TEAM, { messageId: 999, actor: 'user:1', emojis: [EMOJIS.THUMBS_UP] })
  assert.equal(await database.messageReaction.count(), 0)
})

test('deleting a training post deletes its reactions', async () => {
  const { database, store, react } = await announced()
  await react('user:1', EMOJIS.THUMBS_UP)

  await store.deleteTrainingsBefore(new Date(TRAINING.getTime() + 1))

  assert.equal(await database.messageReaction.count(), 0)
})

test('a failed reaction write is logged, not thrown', async () => {
  const errors = mock.method(console, 'error', () => {})
  try {
    const failing = { recordReaction: async () => { throw new Error('database locked') } }
    await recordReaction(failing, TEAM, { messageId: POST_ID, actor: 'user:1', emojis: [EMOJIS.THUMBS_UP] })
    assert.ok(errors.mock.calls.some(call => String(call.arguments[0]).includes('database locked')))
  } finally {
    errors.mock.restore()
  }
})
