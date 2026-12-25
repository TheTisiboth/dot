import './helpers/testEnv'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { auditLog } from '#adapters/db/auditLog'
import { quizBank, seedQuizQuestions } from '#adapters/db/quizBank'
import { quizChanges } from '#adapters/db/quizChanges'
import { quizPosts } from '#adapters/db/quizPosts'
import { quizQuestionSchema } from '#adapters/api/contract'
import { quizRequestCommand, requestNotices, requestText } from '#adapters/commands/quizRequests'
import { routeCommands } from '#adapters/commands/registry'
import { senderFor } from '#adapters/telegram/sender'
import { quizEdits } from '#quiz/application/edits'
import { type QuizChangeRequest } from '#quiz/domain/edits'
import { type BankQuestion } from '#quiz/domain/question'
import { QUIZ_QUESTIONS } from '#quiz/data'
import { escapeHtml } from '#shared/html'
import { POLL_LIMITS } from '#shared/pollLimits'
import { makeFakeBot } from './fakes/bot'
import { migratedDatabase } from './helpers/database'
import { testConfig } from './fixtures/config'

const REVIEWER = { telegramId: '1', name: 'Owner', reviewer: true }
const PLAYER = { telegramId: '2', name: 'Alex', reviewer: false }
const RULES_CHAT = { chatId: '-100777' }
const [FIRST] = QUIZ_QUESTIONS as [BankQuestion]

const build = async ({ trainerChatDown = false } = {}) => {
  const database = await migratedDatabase()
  await seedQuizQuestions(database, QUIZ_QUESTIONS)
  const notified: Array<{ to: string; request: QuizChangeRequest }> = []
  const reports: string[] = []
  const notice = (to: string, down = false) => ({ to, send: async (request: QuizChangeRequest) => { if (down) throw new Error('Forbidden: bot was kicked'); notified.push({ to, request }) } })
  const edits = quizEdits({
    store: quizChanges(database), record: auditLog(database), notices: [notice('trainers', trainerChatDown), notice('owner')], report: async text => { reports.push(text) }
  })
  const bank = quizBank(database)
  const audited = async () => await database.auditEntry.findMany()
  return { database, edits, bank, notified, reports, audited }
}

const NEW_QUESTION = {
  difficulty: 'easy' as const, modes: ['outdoor' as const], question: 'How many players of a team are on the field?', answer: 'Seven', wrong: ['Six'],
  source: { title: 'WFDF rules', url: 'https://rules.wfdf.sport' }, signal: false
}
const edited = (answer: string): BankQuestion => ({ ...FIRST, answer })

test('a reviewer\'s edit applies at once: the next quiz reads it, with one audit entry, and nobody is asked to review', async () => {
  const { edits, bank, notified, audited } = await build()

  const result = await edits.submit({ kind: 'update', question: edited('Edited'), baseVersion: 1 }, REVIEWER, new Date())

  assert.deepEqual(result, { applied: FIRST.id })
  assert.equal((await bank.all()).find(({ id }) => id === FIRST.id)?.answer, 'Edited')
  assert.equal((await edits.stored(FIRST.id))?.version, 2)
  assert.equal(notified.length, 0)
  assert.equal((await audited()).length, 1)
})

test('a user\'s edit changes nothing until a reviewer approves it; trainers and owner are told once; approval applies it', async () => {
  const { edits, bank, notified, audited } = await build()

  const result = await edits.submit({ kind: 'update', question: edited('Proposed'), baseVersion: 1 }, PLAYER, new Date())
  assert.ok('requested' in result)
  assert.equal((await bank.find(FIRST.id))?.answer, FIRST.answer)
  assert.deepEqual(notified.map(({ to }) => to), ['trainers', 'owner'])

  assert.deepEqual(await edits.approve(result.requested, REVIEWER, new Date()), { approved: true })
  assert.equal((await bank.find(FIRST.id))?.answer, 'Proposed')
  assert.equal((await edits.requests(REVIEWER))[0]?.status, 'approved')
  assert.equal((await audited()).length, 1)
  assert.ok('refused' in await edits.approve(result.requested, REVIEWER, new Date()))
})

test('a user\'s new question joins the bank once approved, under an id the server gave it', async () => {
  const { edits, bank, notified } = await build()

  const result = await edits.submit({ kind: 'create', question: NEW_QUESTION }, PLAYER, new Date())
  assert.ok('requested' in result)
  assert.equal(notified.length, 2)
  assert.equal((await bank.all()).length, QUIZ_QUESTIONS.length)

  assert.deepEqual(await edits.approve(result.requested, REVIEWER, new Date()), { approved: true })
  const added = (await bank.all()).filter(({ question }) => question === NEW_QUESTION.question)
  assert.equal(added.length, 1)
})

test('a request to archive names the question by its text and its id, as hand-signal questions share one text', async () => {
  const { edits, notified } = await build()

  await edits.submit({ kind: 'archive', id: FIRST.id, baseVersion: 1 }, PLAYER, new Date())

  assert.deepEqual(notified.map(({ request }) => request.question), [FIRST.question, FIRST.question])
  assert.equal((await edits.requests(PLAYER))[0]?.question, FIRST.question)
  assert.ok(notified.every(({ request }) => [FIRST.question, FIRST.id].every(part => requestText(request).includes(escapeHtml(part)))))
})

test('reviewers of an edit see each field it changes, and only those, until it is reviewed', async () => {
  const { edits, notified } = await build()
  const [kept = '', dropped = ''] = FIRST.wrong
  const question: BankQuestion = { ...FIRST, wrong: [...FIRST.wrong.filter(text => text !== dropped), 'Another option'], explanation: 'Clearer', signal: !FIRST.signal }

  const result = await edits.submit({ kind: 'update', question, baseVersion: 1 }, PLAYER, new Date())
  assert.ok('requested' in result)

  const [pending] = await edits.requests(REVIEWER)
  assert.equal(pending?.effect?.stale, false)
  assert.deepEqual(pending.effect.changes.map(({ removed, added }) => ({ removed, added })), [
    { removed: [dropped], added: ['Another option'] },
    { removed: FIRST.explanation === undefined ? [] : [FIRST.explanation], added: ['Clearer'] },
    { removed: [FIRST.signal ? 'yes' : 'no'], added: [FIRST.signal ? 'no' : 'yes'] }
  ])
  const [told] = notified.map(({ request }) => requestText(request))
  assert.ok([dropped, 'Another option', 'Clearer'].every(text => told?.includes(escapeHtml(text))))
  assert.equal(told?.includes(escapeHtml(kept)), false)

  await edits.approve(result.requested, REVIEWER, new Date())
  assert.equal((await edits.requests(REVIEWER))[0]?.effect, undefined)
})

test('reviewers of a new question see all of it', async () => {
  const { edits } = await build()

  await edits.submit({ kind: 'create', question: NEW_QUESTION }, PLAYER, new Date())

  const added = (await edits.requests(REVIEWER))[0]?.effect?.changes.flatMap(change => change.added) ?? []
  assert.ok([NEW_QUESTION.question, NEW_QUESTION.answer, ...NEW_QUESTION.wrong, NEW_QUESTION.source.url].every(text => added.includes(text)))
})

test('a request on a question changed since is shown as such, rather than as undoing that change', async () => {
  const { edits } = await build()
  await edits.submit({ kind: 'update', question: edited('Proposed'), baseVersion: 1 }, PLAYER, new Date())
  await edits.submit({ kind: 'update', question: edited('Owner edit'), baseVersion: 1 }, REVIEWER, new Date())

  assert.deepEqual((await edits.requests(REVIEWER))[0]?.effect, { stale: true, changes: [] })
})

test('the longest change still fits in a Telegram message', async () => {
  const { edits, notified } = await build()
  const long = '🥏'.repeat(POLL_LIMITS.message / 2)
  const question = { ...NEW_QUESTION, question: long, explanation: long, wrong: Array.from({ length: 9 }, (_, i) => `${i}${'&'.repeat(99)}`), source: { title: long, url: `https://rules.wfdf.sport/${long}` } }

  await edits.submit({ kind: 'create', question }, PLAYER, new Date())

  const [told = ''] = notified.map(({ request }) => requestText(request))
  assert.ok(told.length < POLL_LIMITS.message)
  // Throws on half an emoji
  assert.doesNotThrow(() => encodeURIComponent(told))
})

test('a notice that fails is reported, the others still go out, and the request waits all the same', async () => {
  const { edits, notified, reports } = await build({ trainerChatDown: true })

  const result = await edits.submit({ kind: 'update', question: edited('Proposed'), baseVersion: 1 }, PLAYER, new Date())

  assert.ok('requested' in result)
  assert.deepEqual(notified.map(({ to }) => to), ['owner'])
  assert.equal(reports.length, 1)
  assert.ok(reports[0]?.includes('trainers'))
  assert.equal((await edits.requests(REVIEWER))[0]?.status, 'pending')
})

test('a rejected request leaves the question as it was, and its requester sees the reason', async () => {
  const { edits, bank, audited } = await build()
  const result = await edits.submit({ kind: 'update', question: edited('Proposed'), baseVersion: 1 }, PLAYER, new Date())
  assert.ok('requested' in result)

  assert.deepEqual(await edits.reject(result.requested, REVIEWER, 'Wrong rule', new Date()), { rejected: true })

  assert.equal((await bank.find(FIRST.id))?.answer, FIRST.answer)
  const [request] = await edits.requests(PLAYER)
  assert.equal(request?.status, 'rejected')
  assert.equal(request?.reason, 'Wrong rule')
  assert.equal((await audited()).length, 0)
})

test('a request made on a version edited since is refused at approval, and rejected with why', async () => {
  const { edits, bank } = await build()
  const request = await edits.submit({ kind: 'update', question: edited('Proposed'), baseVersion: 1 }, PLAYER, new Date())
  assert.ok('requested' in request)
  await edits.submit({ kind: 'update', question: edited('Owner edit'), baseVersion: 1 }, REVIEWER, new Date())

  assert.ok('refused' in await edits.approve(request.requested, REVIEWER, new Date()))

  assert.equal((await bank.find(FIRST.id))?.answer, 'Owner edit')
  const [stale] = await edits.requests(REVIEWER)
  assert.equal(stale?.status, 'rejected')
  assert.ok(stale?.reason)
})

test('a reviewer\'s edit made on an old version is refused, nothing stored', async () => {
  const { edits, bank } = await build()
  await edits.submit({ kind: 'update', question: edited('First'), baseVersion: 1 }, REVIEWER, new Date())

  assert.ok('refused' in await edits.submit({ kind: 'update', question: edited('Second'), baseVersion: 1 }, REVIEWER, new Date()))
  assert.equal((await bank.find(FIRST.id))?.answer, 'First')
})

test('an archived question is no longer picked, and keeps its answer and its posts', async () => {
  const { database, edits, bank } = await build()
  const posts = quizPosts(database)
  await posts.recordPost(RULES_CHAT, { messageId: 1, questionId: FIRST.id, postedAt: new Date(2027, 4, 1) })

  await edits.submit({ kind: 'archive', id: FIRST.id, baseVersion: 1 }, REVIEWER, new Date())

  assert.equal((await bank.all()).some(({ id }) => id === FIRST.id), false)
  assert.equal((await bank.find(FIRST.id))?.answer, FIRST.answer)
  assert.deepEqual(await posts.getAskedQuizIds(RULES_CHAT), [FIRST.id])
})

test('an unarchived question is picked again, a user\'s unarchive only once approved', async () => {
  const { edits, bank, notified } = await build()
  const picked = async () => (await bank.all()).some(({ id }) => id === FIRST.id)
  await edits.submit({ kind: 'archive', id: FIRST.id, baseVersion: 1 }, REVIEWER, new Date())

  const result = await edits.submit({ kind: 'unarchive', id: FIRST.id, baseVersion: 2 }, PLAYER, new Date())
  assert.ok('requested' in result)
  assert.equal(await picked(), false)
  assert.ok(notified.every(({ request }) => requestText(request).includes('Unarchive')))

  assert.deepEqual(await edits.approve(result.requested, REVIEWER, new Date()), { approved: true })
  assert.equal(await picked(), true)
})

test('a reviewer\'s new questions are added at once, each under its own id', async () => {
  const { edits, bank } = await build()

  const results = [await edits.submit({ kind: 'create', question: NEW_QUESTION }, REVIEWER, new Date()), await edits.submit({ kind: 'create', question: NEW_QUESTION }, REVIEWER, new Date())]

  const ids = results.map(result => 'applied' in result ? result.applied : '')
  assert.equal(new Set(ids).size, 2)
  for (const id of ids) {
    assert.equal((await bank.find(id))?.question, NEW_QUESTION.question)
  }
})

test('the bank never overwrites a question whose id a new one would take', async () => {
  const { database, bank } = await build()

  assert.deepEqual(await quizChanges(database).apply({ kind: 'create', question: edited('Overwritten') }), { refused: 'taken' })
  assert.equal((await bank.find(FIRST.id))?.answer, FIRST.answer)
})

test('the panel holds a question to the poll limits, to the shipped images and to a web link as its source', () => {
  const valid = { ...FIRST, image: 'assets/signals/01-foul.png' }

  assert.ok(quizQuestionSchema.safeParse(valid).success)
  assert.equal(quizQuestionSchema.safeParse({ ...valid, answer: 'x'.repeat(101) }).success, false)
  assert.equal(quizQuestionSchema.safeParse({ ...valid, wrong: Array.from({ length: 10 }, (_, i) => `Option ${i}`) }).success, false)
  assert.equal(quizQuestionSchema.safeParse({ ...valid, wrong: [valid.answer] }).success, false)
  assert.equal(quizQuestionSchema.safeParse({ ...valid, image: '../.env' }).success, false)
  assert.equal(quizQuestionSchema.safeParse({ ...valid, source: { title: 'WFDF rules', url: 'javascript:alert(1)' } }).success, false)
  // A photo's caption holds less than a message
  const long = { ...valid, explanation: 'x'.repeat(1000) }
  assert.ok(quizQuestionSchema.safeParse(long).success)
  assert.equal(quizQuestionSchema.safeParse({ ...long, answerImage: 'assets/signals/foul.png' }).success, false)
})

test('the owner approves from the DM buttons; a tap from anyone else changes nothing', async () => {
  const { edits, bank } = await build()
  const bot = makeFakeBot()
  routeCommands(bot, [quizRequestCommand({ edits, ownerTelegramId: REVIEWER.telegramId })], testConfig().telegram.adminChatId, senderFor(bot.api))
  const request = await edits.submit({ kind: 'update', question: edited('Proposed'), baseVersion: 1 }, PLAYER, new Date())
  assert.ok('requested' in request)

  await bot.tap(`quiz_requests:approve:${request.requested}`, { chatId: 999, private: true, messageId: 5 })
  assert.equal((await bank.find(FIRST.id))?.answer, FIRST.answer)

  await bot.tap(`quiz_requests:approve:${request.requested}`, { chatId: Number(REVIEWER.telegramId), private: true, messageId: 5 })
  assert.equal((await bank.find(FIRST.id))?.answer, 'Proposed')
})

/** What the real notices send for a player's request. */
const noticesSent = async ({ trainerMessages = true, ownerTelegramId }: { trainerMessages?: boolean; ownerTelegramId?: string }) => {
  const { edits, notified } = await build()
  const { team, telegram } = testConfig()
  const bot = makeFakeBot()
  await edits.submit({ kind: 'update', question: edited('Proposed'), baseVersion: 1 }, PLAYER, new Date())
  const request = notified[0]?.request
  assert.ok(request)

  const notices = requestNotices({ settings: () => ({ ...team, rulesQuiz: { ...team.rulesQuiz, requestNoticesEnabled: trainerMessages } }), messenger: senderFor(bot.api), trainerChat: telegram.trainerChat, panelUrl: new URL('https://panel.example'), ownerTelegramId })
  for (const { send } of notices) await send(request)
  return { request, sent: bot.sent, toTrainers: bot.sentTo(telegram.trainerChat.chatId) }
}

test('a request reaches the trainer chat with a link to the panel, and the owner in private with Approve and Reject', async () => {
  const { request, sent, toTrainers } = await noticesSent({ ownerTelegramId: REVIEWER.telegramId })

  assert.equal(sent.length, 2)
  assert.ok(toTrainers[0]?.text.includes(requestText(request)))
  assert.ok(toTrainers[0]?.text.includes('https://panel.example/requests'))
  const toOwner = sent.find(({ chatId }) => chatId === REVIEWER.telegramId)
  assert.ok(toOwner)
  assert.ok(toOwner.text.includes(requestText(request)))
  assert.ok(['approve', 'reject'].every(decision => JSON.stringify(toOwner.options.reply_markup).includes(`quiz_requests:${decision}:${request.id}`)))
})

test('with the notices to trainers off, a request is told to the owner only', async () => {
  const { sent } = await noticesSent({ trainerMessages: false, ownerTelegramId: REVIEWER.telegramId })

  assert.deepEqual(sent.map(({ chatId }) => chatId), [REVIEWER.telegramId])
})

test('with no owner set, a request is told to the trainer chat only', async () => {
  const { sent, toTrainers } = await noticesSent({})

  assert.equal(sent.length, 1)
  assert.deepEqual(sent, toTrainers)
})
