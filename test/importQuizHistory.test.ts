import './helpers/testEnv'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { importQuizHistory } from '#quiz/application/importHistory'
import { type PostedQuiz } from '#quiz/ports'

const RULES = { chatId: '-400' }
const PAST: PostedQuiz[] = [{ messageId: 3, questionId: 'r1_01', postedAt: new Date(0) }]

const fakes = (empty: boolean) => {
  const imported: PostedQuiz[][] = []
  let reads = 0
  return {
    imported,
    reads: () => reads,
    archive: { getPostedQuizzes: async () => { reads++; return PAST } },
    store: { isEmpty: async () => empty, importPosts: async (_chat: unknown, posts: PostedQuiz[]) => { imported.push(posts); return posts.length } }
  }
}

test('an empty database gets the rules chat\'s past posts', async t => {
  const { archive, store, imported } = fakes(true)
  t.mock.method(console, 'log', () => undefined)
  await importQuizHistory(RULES, archive, store)
  assert.deepEqual(imported, [PAST])
})

test('a database with posts is left as is, without reading the whole chat', async () => {
  const { archive, store, imported, reads } = fakes(false)
  await importQuizHistory(RULES, archive, store)
  assert.deepEqual(imported, [])
  assert.equal(reads(), 0)
})
