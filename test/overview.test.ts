import './helpers/testEnv'
import { test, afterEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import { call } from '@orpc/server'
import { apiRouter } from '#adapters/api/router'
import { llmWriter } from '#adapters/ollama/llmWriter'
import { senderFor } from '#adapters/telegram/sender'
import { timer } from '#adapters/scheduler/timer'
import { AttendanceMonitor } from '#training/application/attendance'
import { trainingMessages } from '#training/application/messages'
import { trainingStatus } from '#training/application/status'
import { makeFakeBot } from './fakes/bot'
import { makeFakeTrainingHistory, makeFakeTrainingStore, TRAINING_POST_ID } from './fakes/trainingHistory'
import { HOUR_MS, startAt } from './helpers/clock'
import { SUMMER_TRAINING, at, beforeTraining } from './fixtures/dates'
import { calendarWith, movedTo, testConfig } from './fixtures/config'

const config = testConfig({ TEAM_CHAT_ID: '-1001234' })
const ATTENDING = 5
const USER = { telegramId: '2', name: 'Alex', role: 'admin' as const }
type Health = Record<string, { status: 'ok' | 'disabled' | 'down'; error?: string }>
const HEALTHY: Health = { telegram: { status: 'ok' }, database: { status: 'ok' }, mtproto: { status: 'ok' } }

const overviewAt = async ({ health = HEALTHY, moved = false, announced = true }: { health?: Health; moved?: boolean; announced?: boolean } = {}) => {
  const bot = makeFakeBot()
  const calendar = calendarWith(config, moved ? movedTo({ hour: 20, minute: 15 }) : undefined)
  const attendance = new AttendanceMonitor(config, () => config.team, calendar, trainingMessages(llmWriter(config.ollama, null, () => true)), makeFakeTrainingHistory({ thumbsUp: ATTENDING, postId: announced ? TRAINING_POST_ID : undefined }), senderFor(bot.api), timer, makeFakeTrainingStore())
  const router = apiRouter({
    config, settings: () => config.team, status: trainingStatus(calendar, attendance), rulesQuiz: { answerDue: () => undefined },
    nextTraining: { mode: () => 'outdoor' }, dependencies: async () => health, startedAt: at(2027, 6, 1), version: '9.9.9'
  })
  return await call(router.overview, undefined, { context: { authentication: { user: USER } } })
}

afterEach(() => { mock.timers.reset() })

test('the overview shows the next training, its announcement and count, as /status reads them', async () => {
  startAt(beforeTraining(20 * HOUR_MS))

  const overview = await overviewAt()

  assert.deepEqual(overview.training.startsAt, SUMMER_TRAINING.at)
  assert.equal(overview.training.state, 'regular')
  assert.deepEqual(overview.announcement, { state: 'posted', link: `https://t.me/c/1234/${TRAINING_POST_ID}` })
  assert.equal(overview.count?.count, ATTENDING)
  assert.equal(overview.checks.attendanceReminder, undefined)
})

test('before the announcement, it says when it is due and counts nothing', async () => {
  startAt(beforeTraining(30 * HOUR_MS))

  const overview = await overviewAt({ announced: false })

  assert.deepEqual(overview.announcement, { state: 'due', at: beforeTraining(24 * HOUR_MS) })
  assert.equal(overview.count, null)
})

test('a moved training shows as moved, at its new start', async () => {
  startAt(beforeTraining(30 * HOUR_MS))

  const overview = await overviewAt({ moved: true, announced: false })

  assert.equal(overview.training.state, 'moved')
  assert.deepEqual(overview.training.startsAt, at(2027, 6, 9, 20, 15))
})

test('a dependency down shows as down, MTProto down leaves the count unread, and the overview still answers', async () => {
  startAt(beforeTraining(20 * HOUR_MS))
  const health: Health = { ...HEALTHY, mtproto: { status: 'down', error: 'disconnected' } }

  const overview = await overviewAt({ health })

  assert.deepEqual(overview.health, health)
  assert.equal(overview.count, null)
})
