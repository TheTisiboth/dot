import './helpers/testEnv'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { auditLog } from '#adapters/db/auditLog'
import { quizBank, quizChanges, seedQuizQuestions } from '#adapters/db/quizBank'
import { quizPosts } from '#adapters/db/quizPosts'
import { quizQuestionSchema } from '#adapters/api/contract'
import { quizRequestCommand } from '#adapters/commands/quizRequests'
import { routeCommands } from '#adapters/commands/registry'
import { senderFor } from '#adapters/telegram/sender'
import { quizEdits } from '#quiz/application/edits'
import { type QuizChangeRequest } from '#quiz/domain/edits'
import { type BankQuestion } from '#quiz/domain/question'
import { QUIZ_QUESTIONS } from '#quiz/data'
import { makeFakeBot } from './fakes/bot'
import { migratedDatabase } from './helpers/database'
import { testConfig } from './fixtures/config'

const OWNER = { telegramId: '1', name: 'Owner', owner: true }
const ADMIN = { telegramId: '2', name: 'Alex', owner: false }
const RULES_CHAT = { chatId: '-100777' }
const [FIRST] = QUIZ_QUESTIONS as [BankQuestion]

const build = async () => {
  const database = await migratedDatabase()
  await seedQuizQuestions(database, QUIZ_QUESTIONS)
  const notified: QuizChangeRequest[] = []
  const edits = quizEdits({ store: quizChanges(database), record: auditLog(database), notifyOwner: async request => { notified.push(request) } })
  const bank = quizBank(database)
  const audited = async () => await database.auditEntry.findMany()
  return { database, edits, bank, notified, audited }
}

const edited = (answer: string): BankQuestion => ({ ...FIRST, answer })

test('an owner edit applies at once: the next quiz reads it, with one audit entry', async () => {
  const { edits, bank, audited } = await build()

  const result = await edits.submit({ kind: 'update', question: edited('Edited'), baseVersion: 1 }, OWNER, new Date())

  assert.deepEqual(result, { applied: true })
  assert.equal((await bank.all()).find(({ id }) => id === FIRST.id)?.answer, 'Edited')
  assert.equal((await edits.stored(FIRST.id))?.version, 2)
  assert.equal((await audited()).length, 1)
})

test('an admin edit changes nothing until the owner approves it; the owner is told once; approval applies it', async () => {
  const { edits, bank, notified, audited } = await build()

  const result = await edits.submit({ kind: 'update', question: edited('Proposed'), baseVersion: 1 }, ADMIN, new Date())
  assert.ok('requested' in result)
  assert.equal((await bank.find(FIRST.id))?.answer, FIRST.answer)
  assert.equal(notified.length, 1)

  assert.deepEqual(await edits.approve(result.requested, OWNER, new Date()), { approved: true })
  assert.equal((await bank.find(FIRST.id))?.answer, 'Proposed')
  assert.equal((await edits.requests())[0]?.status, 'approved')
  assert.equal((await audited()).length, 1)
  assert.ok('refused' in await edits.approve(result.requested, OWNER, new Date()))
})

test('a rejected request leaves the question as it was, and its requester sees the reason', async () => {
  const { edits, bank, audited } = await build()
  const result = await edits.submit({ kind: 'update', question: edited('Proposed'), baseVersion: 1 }, ADMIN, new Date())
  assert.ok('requested' in result)

  assert.deepEqual(await edits.reject(result.requested, OWNER, 'Wrong rule', new Date()), { rejected: true })

  assert.equal((await bank.find(FIRST.id))?.answer, FIRST.answer)
  const [request] = await edits.requests()
  assert.equal(request?.status, 'rejected')
  assert.equal(request?.reason, 'Wrong rule')
  assert.equal((await audited()).length, 0)
})

test('a request made on a version edited since is refused at approval, and rejected with why', async () => {
  const { edits, bank } = await build()
  const request = await edits.submit({ kind: 'update', question: edited('Proposed'), baseVersion: 1 }, ADMIN, new Date())
  assert.ok('requested' in request)
  await edits.submit({ kind: 'update', question: edited('Owner edit'), baseVersion: 1 }, OWNER, new Date())

  assert.ok('refused' in await edits.approve(request.requested, OWNER, new Date()))

  assert.equal((await bank.find(FIRST.id))?.answer, 'Owner edit')
  const [stale] = await edits.requests()
  assert.equal(stale?.status, 'rejected')
  assert.ok(stale?.reason)
})

test('an owner edit made on an old version is refused, nothing stored', async () => {
  const { edits, bank } = await build()
  await edits.submit({ kind: 'update', question: edited('First'), baseVersion: 1 }, OWNER, new Date())

  assert.ok('refused' in await edits.submit({ kind: 'update', question: edited('Second'), baseVersion: 1 }, OWNER, new Date()))
  assert.equal((await bank.find(FIRST.id))?.answer, 'First')
})

test('an archived question is never picked again, and keeps its answer and its posts', async () => {
  const { database, edits, bank } = await build()
  const posts = quizPosts(database)
  await posts.importPosts(RULES_CHAT, [{ messageId: 1, questionId: FIRST.id, postedAt: new Date(2027, 4, 1) }])

  await edits.submit({ kind: 'archive', id: FIRST.id, baseVersion: 1 }, OWNER, new Date())

  assert.equal((await bank.all()).some(({ id }) => id === FIRST.id), false)
  assert.equal((await bank.find(FIRST.id))?.answer, FIRST.answer)
  assert.deepEqual(await posts.getAskedQuizIds(RULES_CHAT), [FIRST.id])
})

test('a create with a taken id is refused; a new id is added', async () => {
  const { edits, bank } = await build()

  assert.ok('refused' in await edits.submit({ kind: 'create', question: FIRST }, OWNER, new Date()))
  assert.deepEqual(await edits.submit({ kind: 'create', question: { ...FIRST, id: 'brand_new' } }, OWNER, new Date()), { applied: true })
  assert.ok(await bank.find('brand_new'))
})

test('the panel holds a question to the poll limits and to the shipped images', () => {
  const valid = { ...FIRST, image: 'assets/signals/01-foul.png' }

  assert.ok(quizQuestionSchema.safeParse(valid).success)
  assert.equal(quizQuestionSchema.safeParse({ ...valid, answer: 'x'.repeat(101) }).success, false)
  assert.equal(quizQuestionSchema.safeParse({ ...valid, wrong: Array.from({ length: 10 }, (_, i) => `Option ${i}`) }).success, false)
  assert.equal(quizQuestionSchema.safeParse({ ...valid, wrong: [valid.answer] }).success, false)
  assert.equal(quizQuestionSchema.safeParse({ ...valid, image: '../.env' }).success, false)
  assert.equal(quizQuestionSchema.safeParse({ ...valid, id: 'Has Spaces' }).success, false)
})

test('the owner approves from the DM buttons; a tap from anyone else changes nothing', async () => {
  const { edits, bank } = await build()
  const bot = makeFakeBot()
  routeCommands(bot, [quizRequestCommand({ edits, ownerTelegramId: OWNER.telegramId })], testConfig().telegram.adminChatId, senderFor(bot.api))
  const request = await edits.submit({ kind: 'update', question: edited('Proposed'), baseVersion: 1 }, ADMIN, new Date())
  assert.ok('requested' in request)

  await bot.tap(`quiz_requests:approve:${request.requested}`, { chatId: 999, private: true, messageId: 5 })
  assert.equal((await bank.find(FIRST.id))?.answer, FIRST.answer)

  await bot.tap(`quiz_requests:approve:${request.requested}`, { chatId: Number(OWNER.telegramId), private: true, messageId: 5 })
  assert.equal((await bank.find(FIRST.id))?.answer, 'Proposed')
})
