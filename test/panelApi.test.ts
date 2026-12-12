import './helpers/testEnv'
import { test, afterEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import { type ORPCError, call } from '@orpc/server'
import { apiRouter } from '#adapters/api/router'
import { auditLog } from '#adapters/db/auditLog'
import { quizChanges } from '#adapters/db/quizBank'
import { quizEdits } from '#quiz/application/edits'
import { attendanceHistory } from '#adapters/db/attendanceHistory'
import { attendanceYear } from '#training/application/attendanceHistory'
import { llmWriter } from '#adapters/ollama/llmWriter'
import { senderFor } from '#adapters/telegram/sender'
import { timer } from '#adapters/scheduler/timer'
import { AttendanceMonitor } from '#training/application/attendance'
import { trainingMessages } from '#training/application/messages'
import { trainingOverrides } from '#training/application/overrides'
import { trainingState, trainingStatus, trainingsAhead } from '#training/application/status'
import { trainingCalendar } from '#training/domain/calendar'
import { CHANGE_NOTICE_SIGNATURE } from '#training/domain/markers'
import { makeFakeBot } from './fakes/bot'
import { makeFakeOverrideStore, makeFakeTrainingHistory, makeFakeTrainingStore, TRAINING_POST_ID } from './fakes/trainingHistory'
import { migratedDatabase } from './helpers/database'
import { HOUR_MS, startAt } from './helpers/clock'
import { SUMMER_TRAINING, at, beforeTraining } from './fixtures/dates'
import { testConfig } from './fixtures/config'

const config = testConfig({ TEAM_CHAT_ID: '-1001234' })
const ATTENDING = 5
const USER = { telegramId: '2', name: 'Alex', role: 'admin' as const }
const TRAINING = SUMMER_TRAINING.at
type Health = Record<string, { status: 'ok' | 'disabled' | 'down'; error?: string }>
const HEALTHY: Health = { telegram: { status: 'ok' }, database: { status: 'ok' }, mtproto: { status: 'ok' } }

const build = async ({ health = HEALTHY, announced = true }: { health?: Health; announced?: boolean } = {}) => {
  const bot = makeFakeBot()
  const database = await migratedDatabase()
  const store = makeFakeOverrideStore()
  const calendar = trainingCalendar(() => config.team, store.all)
  const attendance = new AttendanceMonitor(config, () => config.team, calendar, trainingMessages(llmWriter(config.ollama, null, () => true)), makeFakeTrainingHistory({ thumbsUp: ATTENDING, postId: announced ? TRAINING_POST_ID : undefined }), senderFor(bot.api), timer, makeFakeTrainingStore())
  const router = apiRouter({
    config, settings: () => config.team, status: trainingStatus(calendar, attendance), stateOf: trainingState(calendar), trainingsAhead: trainingsAhead(calendar),
    overrides: trainingOverrides({ config, calendar, store, attendance, messenger: senderFor(bot.api) }), audit: auditLog(database),
    settingsStore: { current: () => config.team }, updateSettings: async () => ({ settings: config.team }), attendanceYear: attendanceYear(attendanceHistory(database)), quizCatalog: { list: async () => { throw new Error('not read here') }, question: async () => undefined },
    quizEdits: quizEdits({ store: quizChanges(database), record: auditLog(database), notifyOwner: async () => {} }),
    rulesQuiz: { answerDue: () => undefined }, nextTraining: { mode: () => 'outdoor' }, historyReadable: () => health.mtproto?.status === 'ok',
    dependencies: async () => health, startedAt: at(2027, 6, 1), version: '9.9.9'
  })
  const context = { context: { authentication: { user: USER } } }
  const teamNotices = () => bot.sentTo(config.telegram.teamChat.chatId).filter(({ text }) => text.includes(CHANGE_NOTICE_SIGNATURE))
  const audited = async () => await database.auditEntry.findMany({ orderBy: { id: 'asc' } })
  return { router, context, teamNotices, audited, attendance: attendanceHistory(database) }
}

afterEach(() => { mock.timers.reset() })

test('the overview shows the next training, its announcement and count, as /status reads them', async () => {
  startAt(beforeTraining(20 * HOUR_MS))
  const { router, context } = await build()

  const overview = await call(router.overview, undefined, context)

  assert.deepEqual(overview.training.startsAt, TRAINING)
  assert.equal(overview.training.state, 'regular')
  assert.deepEqual(overview.announcement, { state: 'posted', link: `https://t.me/c/1234/${TRAINING_POST_ID}` })
  assert.equal(overview.count?.count, ATTENDING)
})

test('before the announcement, the overview says when it is due and counts nothing', async () => {
  startAt(beforeTraining(30 * HOUR_MS))
  const { router, context } = await build({ announced: false })

  const overview = await call(router.overview, undefined, context)

  assert.deepEqual(overview.announcement, { state: 'due', at: beforeTraining(24 * HOUR_MS) })
  assert.equal(overview.count, null)
})

test('a dependency down shows as down, MTProto down leaves the count unread, and the overview still answers', async () => {
  startAt(beforeTraining(20 * HOUR_MS))
  const health: Health = { ...HEALTHY, mtproto: { status: 'down', error: 'disconnected' } }
  const { router, context } = await build({ health })

  const overview = await call(router.overview, undefined, context)

  assert.deepEqual(overview.health, health)
  assert.equal(overview.count, null)
})

test('the trainings list covers 8 weeks, the announced one with its count', async () => {
  startAt(beforeTraining(20 * HOUR_MS))
  const { router, context } = await build()

  const trainings = await call(router.trainings, undefined, context)

  assert.ok(trainings.length > 8)
  assert.deepEqual(trainings[0]?.scheduledAt, TRAINING)
  assert.equal(trainings[0]?.announced?.count, ATTENDING)
  assert.ok(trainings.slice(1).every(({ announced }) => announced === null))
  const last = trainings.at(-1)?.scheduledAt.getTime() ?? 0
  assert.ok(last - TRAINING.getTime() < 8 * 7 * 24 * HOUR_MS)
})

test('a cancel from the panel tells the team on the announcement and is audited with who and what', async () => {
  startAt(beforeTraining(20 * HOUR_MS))
  const { router, context, teamNotices, audited } = await build()

  const result = await call(router.cancelTraining, { scheduledAt: TRAINING }, context)

  assert.equal(result.training.state, 'cancelled')
  assert.ok(result.teamTold)
  assert.equal(teamNotices().length, 1)
  const [entry] = await audited()
  assert.equal(entry?.action, 'cancelTraining')
  assert.equal(entry?.telegramId, USER.telegramId)
  assert.ok(entry && JSON.stringify(entry.before).includes('regular') && JSON.stringify(entry.after).includes('cancelled'))
})

test('a move changes the start the same day, and undo restores the regular training; each audited', async () => {
  startAt(beforeTraining(30 * HOUR_MS))
  const { router, context, audited } = await build({ announced: false })

  const moved = await call(router.moveTraining, { scheduledAt: TRAINING, time: '20:15' }, context)
  const restored = await call(router.undoOverride, { scheduledAt: TRAINING }, context)

  assert.equal(moved.training.state, 'moved')
  assert.deepEqual(moved.training.startsAt, at(2027, 6, 9, 20, 15))
  assert.equal(restored.training.state, 'regular')
  assert.deepEqual(restored.training.startsAt, TRAINING)
  assert.deepEqual((await audited()).map(({ action }) => action), ['moveTraining', 'undoOverride'])
})

test('invalid input is refused with what is wrong, nothing stored nor audited', async () => {
  startAt(beforeTraining(30 * HOUR_MS))
  const { router, context, audited } = await build({ announced: false })

  await assert.rejects(call(router.moveTraining, { scheduledAt: TRAINING, time: '25:00' }, context), (error: ORPCError<string, unknown>) => error.code === 'BAD_REQUEST')
  await assert.rejects(call(router.moveTraining, { scheduledAt: TRAINING }, context), (error: ORPCError<string, unknown>) => error.code === 'BAD_REQUEST')
  await assert.rejects(call(router.cancelTraining, { scheduledAt: at(2027, 6, 10, 19, 30) }, context), (error: ORPCError<string, unknown>) => error.code === 'BAD_REQUEST' && error.message.includes('no training'))
  const trainings = await call(router.trainings, undefined, context)

  assert.equal(trainings[0]?.state, 'regular')
  assert.equal((await audited()).length, 0)
})

test('a year of attendance has one point per record, its summary, and the years with any; an empty year has none', async () => {
  startAt(beforeTraining(20 * HOUR_MS))
  const { router, context, attendance } = await build()
  const record = (trainingAt: Date, thumbsUp: number, outcome: 'held' | 'lowAttendance' | 'cancelled') => ({ trainingAt, season: 'summer' as const, location: 'Park', thumbsUp, needed: 8, outcome })
  // Wednesdays 9 and 16 June 2027, Sunday 13 June 2027
  await attendance.record([record(at(2026, 6, 3, 19, 30), 10, 'held'), record(at(2027, 6, 9, 19, 30), 6, 'held'), record(at(2027, 6, 13, 19, 0), 0, 'cancelled'), record(at(2027, 6, 16, 19, 30), 4, 'lowAttendance')])

  const year = await call(router.attendance, { year: 2027 }, context)
  const empty = await call(router.attendance, { year: 2025 }, context)

  assert.deepEqual(year.years, [2026, 2027])
  assert.equal(year.records.length, 3)
  assert.deepEqual(year.summary, { held: 1, lowAttendance: 1, cancelled: 1, average: 5, byWeekday: [{ weekday: 3, trainings: 2, average: 5 }] })
  assert.equal(empty.records.length, 0)
  assert.equal(empty.summary.average, null)
})

test('an id the bank lacks is NOT_FOUND', async () => {
  startAt(beforeTraining(20 * HOUR_MS))
  const { router, context } = await build()

  await assert.rejects(call(router.quizQuestion, { id: 'nope' }, context), (error: ORPCError<string, unknown>) => error.code === 'NOT_FOUND')
})

test('only the owner reviews quiz requests', async () => {
  startAt(beforeTraining(20 * HOUR_MS))
  const { router, context } = await build()

  await assert.rejects(call(router.reviewQuizRequest, { id: 1, decision: 'approve' }, context), (error: ORPCError<string, unknown>) => error.code === 'FORBIDDEN')
})
