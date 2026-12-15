import './helpers/testEnv'
import { mock, test } from 'node:test'
import assert from 'node:assert/strict'
import type { Poll } from 'grammy/types'
import { quizPosts } from '#adapters/db/quizPosts'
import { pollVotesOf } from '#adapters/telegram/polls'
import { recordVotes } from '#quiz/application/votes'
import { migratedDatabase } from './helpers/database'

const RULES = { chatId: '-400', threadId: 7 }
const POLL_ID = '5432'

const poll = (votes: number[], fields: Partial<Poll> = {}): Poll => ({
  id: POLL_ID, question: 'Q?', options: votes.map((voter_count, at) => ({ persistent_id: String(at), text: String(at), voter_count })), total_voter_count: votes.reduce((sum, count) => sum + count, 0),
  is_closed: false, is_anonymous: true, type: 'quiz', allows_multiple_answers: false, allows_revoting: false, members_only: false, correct_option_ids: [1], ...fields
})

test('a quiz poll maps to its voters and those who picked the right option; a poll without right options is ignored', () => {
  assert.deepEqual(pollVotesOf(poll([3, 13, 5])), { pollId: POLL_ID, voters: 21, correct: 13 })
  assert.equal(pollVotesOf(poll([3, 13, 5], { type: 'regular', correct_option_ids: undefined })), undefined)
})

test('each vote replaces the poll\'s count, and the votes of a poll that is no quiz post are not kept', async () => {
  const database = await migratedDatabase()
  const store = quizPosts(database)
  await store.recordPost(RULES, { messageId: 10, questionId: 'r1_01', postedAt: new Date(Date.UTC(2026, 11, 1)), pollId: 'older' })
  await store.recordPost(RULES, { messageId: 20, questionId: 'r1_02', postedAt: new Date(Date.UTC(2026, 11, 8)), pollId: POLL_ID })
  const vote = async (...votes: number[]) => { const tally = pollVotesOf(poll(votes)); if (tally) await recordVotes(store, tally) }

  await vote(0, 1, 0)
  await vote(2, 1, 0)
  await recordVotes(store, { pollId: 'practice', voters: 9, correct: 9 })

  assert.deepEqual((await store.posts(RULES)).map(({ messageId, votes }) => [messageId, votes]), [[20, { voters: 3, correct: 1 }], [10, undefined]])
})

test('votes that cannot be written are logged, never thrown', async () => {
  const errors = mock.method(console, 'error', () => {})
  await recordVotes({ recordVotes: async () => { throw new Error('database locked') } }, { pollId: POLL_ID, voters: 1, correct: 1 })
  assert.ok(errors.mock.callCount() > 0)
})
