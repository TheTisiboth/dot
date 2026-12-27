import './helpers/testEnv'
import { test, afterEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import { type ORPCError, call } from '@orpc/server'
import { type contract } from '#adapters/api/contract'
import { apiRouter } from '#adapters/api/router'
import { auditLog } from '#adapters/db/auditLog'
import { seedQuizQuestions } from '#adapters/db/quizBank'
import { quizChanges } from '#adapters/db/quizChanges'
import { quizFlags } from '#adapters/db/quizFlags'
import { quizEdits } from '#quiz/application/edits'
import { flagRemoval } from '#quiz/application/flag'
import { QUIZ_QUESTIONS } from '#quiz/data'
import { quizProgress } from '#quiz/domain/progress'
import { type Authentication } from '#panel/application/access'
import { type PanelUser, ROLES, type Role } from '#panel/domain/access'
import { attendanceHistory } from '#adapters/db/attendanceHistory'
import { sentPosts } from '#adapters/db/sentPosts'
import { extraTrainings as extraRows } from '#adapters/db/extraTrainings'
import { tacticRows } from '#adapters/db/tactics'
import { tactics } from '#tactic/application/tactics'
import { tournamentRows } from '#adapters/db/tournaments'
import { tournaments } from '#tournament/application/tournaments'
import { attendanceYear, hasJoined } from '#training/application/attendanceHistory'
import { senderFor } from '#adapters/telegram/sender'
import { announcer } from '#training/application/announcer'
import { extraTrainings } from '#training/application/extraTrainings'
import { trainingOverrides } from '#training/application/overrides'
import { trainingState, trainingStatus, trainingsAhead, trainingsOfMonth } from '#training/application/status'
import { trainingCalendar } from '#training/domain/calendar'
import { memberActor } from '#training/domain/reaction'
import { isChangeNotice, isKeyRequest } from './helpers/posts'
import { makeFakeBot } from './fakes/bot'
import { makeFakeOverrideStore, makeFakeTrainingHistory, makeFakeTrainingStore, TRAINING_POST_ID } from './fakes/trainingHistory'
import { migratedDatabase } from './helpers/database'
import { DAY_MS } from '#shared/time'
import { HOUR_MS, startAt } from './helpers/clock'
import { formatTime } from '#shared/formatters'
import { SUMMER_TRAINING, at, beforeTraining } from './fixtures/dates'
import { testConfig } from './fixtures/config'
import { attendanceMonitor, templateMessages } from './attendanceMonitor'

const config = testConfig({ TEAM_CHAT_ID: '-1001234' })
const ATTENDING = 5
const USER = { telegramId: '2', name: 'Alex' }
interface Caller { context: { authentication: Authentication } }
const as = (role: PanelUser['role'], telegramId = USER.telegramId): Caller => ({ context: { authentication: { user: { ...USER, telegramId, role } } } })
const TRAINING = SUMMER_TRAINING.at
type Health = Record<string, { status: 'ok' | 'disabled' | 'down'; error?: string }>
const HEALTHY: Health = { telegram: { status: 'ok' }, database: { status: 'ok' }, ollama: { status: 'ok' } }

const build = async ({ health = HEALTHY, announced = true, failingChat, readCount = async () => ATTENDING, findAnnouncement }: { health?: Health; announced?: boolean; failingChat?: string; readCount?: () => Promise<number>; findAnnouncement?: () => Promise<number | undefined> } = {}) => {
  const bot = makeFakeBot({ failingChat })
  const database = await migratedDatabase()
  await seedQuizQuestions(database, QUIZ_QUESTIONS)
  const store = makeFakeOverrideStore()
  const extraStore = extraRows(database)
  const calendar = trainingCalendar(() => config.team, store.all, extraStore.all)
  const posts = makeFakeTrainingStore()
  if (announced) await posts.recordSent(config.telegram.teamChat, { trainingAt: TRAINING, post: 'announcement', messageId: TRAINING_POST_ID, sentAt: beforeTraining(24 * HOUR_MS) })
  const attendance = attendanceMonitor({ config, api: bot.api, calendar, history: { ...makeFakeTrainingHistory(), getThumbsUpCount: readCount, findAnnouncement: findAnnouncement ?? posts.findAnnouncement }, store: posts })
  const { announceOnce } = announcer({ config, settings: () => config.team, messages: templateMessages(config), attendance, messenger: senderFor(bot.api), store: posts })
  const router = apiRouter({
    config, settings: () => config.team, status: trainingStatus(calendar, attendance, () => config.team), stateOf: trainingState(calendar), trainingsAhead: trainingsAhead(calendar), trainingsOfMonth: trainingsOfMonth(calendar, attendanceHistory(database)), attendance, announceOnce,
    overrides: trainingOverrides({ config, calendar, store, attendance, messenger: senderFor(bot.api) }), extras: extraTrainings({ calendar, store: extraStore, practiceTimesChanged: async () => {} }), audit: auditLog(database),
    settingsStore: { current: () => config.team }, updateSettings: async () => ({ settings: config.team }), attendanceYear: attendanceYear(attendanceHistory(database), config.telegram.teamChat), hasJoined: hasJoined(attendanceHistory(database), config.telegram.teamChat), quizCatalog: { list: async () => ({ questions: [] }), question: async () => undefined, latest: async () => undefined, card: async () => undefined, progress: async () => quizProgress([], []) },
    quizEdits: quizEdits({ store: quizChanges(database), record: auditLog(database), notices: [], report: async () => {} }), removeFlag: flagRemoval(quizFlags(database)),
    rulesQuiz: { answerDue: () => undefined }, nextTraining: { mode: () => 'outdoor' },
    dependencies: async () => health, startedAt: at(2027, 6, 1), version: '9.9.9', tournaments: tournaments({ store: tournamentRows(database), record: auditLog(database), chat: undefined, settings: () => testConfig().team.tournaments, report: async () => {}, panelUrl: new URL('https://panel.example') }),
    tactics: tactics({ store: tacticRows(database), files: { have: async () => true, removeUnused: async () => 0 }, record: auditLog(database), chat: undefined, settings: () => testConfig().team.tactics, report: async () => {}, panelUrl: new URL('https://panel.example') })
  })
  const context = as('admin')
  const teamNotices = () => bot.sentTo(config.telegram.teamChat.chatId).filter(({ text }) => isChangeNotice(text))
  const audited = async () => await database.auditEntry.findMany({ orderBy: { id: 'asc' } })
  return { router, context, bot, flags: quizFlags(database), teamNotices, audited, attendance: attendanceHistory(database), storedPosts: sentPosts(database) }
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

test('the overview tells whoever asks whether they gave 👍 on the announcement, taken back or not; never a guest', async () => {
  startAt(beforeTraining(20 * HOUR_MS))
  const { router, storedPosts } = await build()
  const { teamChat } = config.telegram
  await storedPosts.recordSent(teamChat, { trainingAt: TRAINING, post: 'announcement', messageId: TRAINING_POST_ID, sentAt: beforeTraining(24 * HOUR_MS) })
  const react = async (telegramId: string, thumbsUp: boolean) => { await storedPosts.recordReaction(teamChat, { messageId: TRAINING_POST_ID, actor: memberActor(telegramId), thumbsUp }) }
  const joined = async (caller: Caller) => (await call(router.overview, undefined, caller)).joined

  await react('7', true)
  assert.equal(await joined(as('user', '7')), true)
  assert.equal(await joined(as('user', '8')), false)
  assert.equal(await joined(as('guest', '7')), false)
  await react('7', false)
  assert.equal(await joined(as('user', '7')), false)
})

test('before the announcement, the overview says when it is due and counts nothing', async () => {
  startAt(beforeTraining(30 * HOUR_MS))
  const { router, context } = await build({ announced: false })

  const overview = await call(router.overview, undefined, context)

  assert.deepEqual(overview.announcement, { state: 'due', at: beforeTraining(24 * HOUR_MS) })
  assert.equal(overview.count, null)
})

test('an announcement that should be out but was not sent is missing; with the history unread, the overview cannot tell', async () => {
  startAt(beforeTraining(20 * HOUR_MS))
  mock.method(console, 'error', () => undefined)

  const read = await build({ announced: false })
  const blind = await build({ findAnnouncement: async () => { throw new Error('database locked') } })

  assert.deepEqual((await call(read.router.overview, undefined, read.context)).announcement, { state: 'missing' })
  assert.deepEqual((await call(blind.router.overview, undefined, blind.context)).announcement, { state: 'unreadable' })
})

test('a dependency down shows as down, a failing read leaves the count out, and the overview still answers', async () => {
  startAt(beforeTraining(20 * HOUR_MS))
  const health: Health = { ...HEALTHY, ollama: { status: 'down', error: 'disconnected' } }
  mock.method(console, 'error', () => undefined)
  const { router, context } = await build({ health, readCount: async () => { throw new Error('database locked') } })

  const overview = await call(router.overview, undefined, context)

  assert.deepEqual(overview.bot?.health, health)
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

const TEAM_CHAT = config.telegram.teamChat.chatId
const TRAINER_CHAT = config.telegram.trainerChat.chatId
// The Sunday practice after it
const LATER = at(2027, 6, 13, 19, 0)
const refusedWith = (why: RegExp) => (error: ORPCError<string, unknown>) => error.code === 'BAD_REQUEST' && why.test(error.message)

test('announcing a training sends its three posts, audits once, and the list then shows its link and count next to the others', async () => {
  startAt(beforeTraining(20 * HOUR_MS))
  const { router, context, bot, audited } = await build()
  const announceable = async () => (await call(router.trainings, undefined, context)).filter(training => training.announceable).map(({ scheduledAt }) => scheduledAt.getTime())
  assert.equal((await announceable()).includes(TRAINING.getTime()), false)
  assert.ok((await announceable()).includes(LATER.getTime()))

  const posts = await call(router.announceTraining, { scheduledAt: LATER }, context)

  assert.deepEqual(Object.values(posts).map(({ status }) => status), ['sent', 'sent', 'sent'])
  const [announcement, key, ...rest] = bot.sentTo(TEAM_CHAT)
  assert.ok(announcement.text.includes('Sunday, Jun 13'))
  assert.ok(isKeyRequest(key.text))
  assert.deepEqual(rest, [])
  assert.equal(bot.sentTo(TRAINER_CHAT).length, 1)

  const [next, later, ...unannounced] = await call(router.trainings, undefined, context)
  assert.equal(next?.announced?.count, ATTENDING)
  assert.deepEqual(later?.announced, { link: `https://t.me/c/1234/${announcement.messageId}`, count: ATTENDING, threshold: config.team.seasons.summer.minAttendance })
  assert.ok(unannounced.every(({ announced }) => announced === null))
  assert.equal((await announceable()).includes(LATER.getTime()), false)

  const entries = await audited()
  assert.equal(entries.length, 1)
  assert.equal(entries[0]?.action, 'announceTraining')
  assert.equal(entries[0]?.telegramId, USER.telegramId)
})

test('a training already announced, cancelled, unknown or past the page is refused, nothing sent nor audited', async () => {
  startAt(beforeTraining(20 * HOUR_MS))
  const { router, context, bot, audited } = await build()
  await call(router.cancelTraining, { scheduledAt: LATER }, context)
  const before = { sent: bot.sent.length, audited: (await audited()).length }
  assert.equal((await call(router.trainings, undefined, context)).find(({ scheduledAt }) => scheduledAt.getTime() === LATER.getTime())?.announceable, false)

  await assert.rejects(call(router.announceTraining, { scheduledAt: TRAINING }, context), refusedWith(/already announced/))
  await assert.rejects(call(router.announceTraining, { scheduledAt: LATER }, context), refusedWith(/cancelled/))
  await assert.rejects(call(router.announceTraining, { scheduledAt: at(2027, 6, 10, 19, 30) }, context), refusedWith(/no training/))
  await assert.rejects(call(router.announceTraining, { scheduledAt: new Date(TRAINING.getTime() + 9 * 7 * DAY_MS) }, context), refusedWith(/no training/))

  assert.deepEqual({ sent: bot.sent.length, audited: (await audited()).length }, before)
})

test('two trainers announcing the same training at once give one announcement and one audit entry', async () => {
  startAt(beforeTraining(3 * DAY_MS))
  const { router, bot, audited } = await build({ announced: false })

  const outcomes = await Promise.allSettled(['11', '12'].map(id => call(router.announceTraining, { scheduledAt: TRAINING }, as('trainer', id))))

  assert.deepEqual(outcomes.map(({ status }) => status).sort(), ['fulfilled', 'rejected'])
  assert.equal(bot.sentTo(TEAM_CHAT).length, 2)
  assert.equal(bot.sentTo(TRAINER_CHAT).length, 1)
  assert.equal((await audited()).length, 1)
})

test('a failed announcement says so, keeps the requests back, is not audited, and can be tried again', async () => {
  startAt(beforeTraining(3 * DAY_MS))
  const { router, context, bot, audited } = await build({ announced: false, failingChat: TEAM_CHAT })

  const failed = await call(router.announceTraining, { scheduledAt: TRAINING }, context)

  // The error itself, which can quote a chat id, stays in the log
  assert.deepEqual(failed.announcement, { status: 'failed' })
  assert.equal(failed.keyRequest.status, 'skipped')
  assert.equal(failed.trainerRequest.status, 'skipped')
  assert.deepEqual(bot.sent, [])
  assert.deepEqual(await audited(), [])

  bot.failingChat = undefined
  assert.equal((await call(router.trainings, undefined, context))[0]?.announceable, true)
  assert.equal((await call(router.announceTraining, { scheduledAt: TRAINING }, context)).announcement.status, 'sent')
})

test('a cancel from the panel tells the team on the announcement, is audited with who and what, and the list names who but not to a guest', async () => {
  startAt(beforeTraining(20 * HOUR_MS))
  const { router, context, teamNotices, audited } = await build()

  const result = await call(router.cancelTraining, { scheduledAt: TRAINING }, context)

  assert.equal(result.training.state, 'cancelled')
  assert.equal(result.teamTold, 'told')
  // Nobody is missing at a training that is off
  assert.equal((await call(router.overview, undefined, context)).count, null)
  assert.equal((await call(router.trainings, undefined, context))[0]?.announced?.count, undefined)
  assert.equal((await call(router.trainings, undefined, context))[0]?.changedBy, USER.name)
  assert.equal((await call(router.trainings, undefined, as('guest')))[0]?.changedBy, undefined)
  assert.equal(teamNotices().length, 1)
  const [entry] = await audited()
  assert.equal(entry?.action, 'cancelTraining')
  assert.equal(entry?.telegramId, USER.telegramId)
  assert.ok(entry && JSON.stringify(entry.before).includes('regular') && JSON.stringify(entry.after).includes('cancelled'))
})

test('a cancel from the panel tells the team its reason, and the list shows it to a guest too; a blank one is none', async () => {
  startAt(beforeTraining(20 * HOUR_MS))
  const { router, context, teamNotices } = await build()

  await call(router.cancelTraining, { scheduledAt: TRAINING, reason: '  Test game  ' }, context)

  assert.ok(teamNotices()[0]?.text.includes('Test game'))
  assert.equal((await call(router.trainings, undefined, as('guest')))[0]?.cancelReason, 'Test game')
  await call(router.undoOverride, { scheduledAt: TRAINING }, context)
  await call(router.cancelTraining, { scheduledAt: TRAINING, reason: '   ' }, context)
  assert.equal((await call(router.trainings, undefined, context))[0]?.cancelReason, undefined)
})

test('a cancel the team could not be told of is saved and audited, and says so', async () => {
  startAt(beforeTraining(20 * HOUR_MS))
  const { router, context, audited } = await build({ failingChat: config.telegram.teamChat.chatId })

  const result = await call(router.cancelTraining, { scheduledAt: TRAINING }, context)

  assert.equal(result.training.state, 'cancelled')
  assert.equal(result.teamTold, 'failed')
  assert.equal((await audited()).length, 1)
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

test('a title from the panel, trimmed, changes the training, which the list and the month show it by', async () => {
  startAt(beforeTraining(30 * HOUR_MS))
  const { router, context } = await build({ announced: false })

  const changed = await call(router.moveTraining, { scheduledAt: TRAINING, title: '  Testspiel  ' }, context)

  assert.equal(changed.training.state, 'moved')
  assert.equal(changed.training.title, 'Testspiel')
  assert.deepEqual(changed.training.startsAt, TRAINING)
  assert.equal((await call(router.trainings, undefined, as('guest')))[0]?.title, 'Testspiel')
  const june = await call(router.monthTrainings, { month: '2027-06' }, context)
  assert.equal(june.find(({ startsAt }) => startsAt.getTime() === TRAINING.getTime())?.title, 'Testspiel')
})

test('invalid input is refused with what is wrong, nothing stored nor audited', async () => {
  startAt(beforeTraining(30 * HOUR_MS))
  const { router, context, audited } = await build({ announced: false })

  await assert.rejects(call(router.moveTraining, { scheduledAt: TRAINING, time: '25:00' }, context), (error: ORPCError<string, unknown>) => error.code === 'BAD_REQUEST')
  await assert.rejects(call(router.moveTraining, { scheduledAt: TRAINING }, context), (error: ORPCError<string, unknown>) => error.code === 'BAD_REQUEST')
  await assert.rejects(call(router.moveTraining, { scheduledAt: TRAINING, location: { name: 'Beach', url: 'javascript:alert(1)' } }, context), (error: ORPCError<string, unknown>) => error.code === 'BAD_REQUEST')
  await assert.rejects(call(router.moveTraining, { scheduledAt: TRAINING, title: '   ' }, context), (error: ORPCError<string, unknown>) => error.code === 'BAD_REQUEST')
  await assert.rejects(call(router.cancelTraining, { scheduledAt: at(2027, 6, 10, 19, 30) }, context), (error: ORPCError<string, unknown>) => error.code === 'BAD_REQUEST' && error.message.includes('no training'))
  const trainings = await call(router.trainings, undefined, context)

  assert.equal(trainings[0]?.state, 'regular')
  assert.equal((await audited()).length, 0)
})

test('an extra training starts from the time and place of the season of its date', async () => {
  const { router, context } = await build()
  const { winter, summer } = config.team.seasons

  assert.deepEqual(await call(router.usualTraining, { date: '2027-06-11' }, context), { time: formatTime(summer.practices[0].time), location: summer.location })
  assert.deepEqual(await call(router.usualTraining, { date: '2027-12-17' }, context), { time: formatTime(winter.practices[0].time), location: winter.location })
})

test('an added training is listed as extra, even past the 8 weeks, each audited once', async () => {
  startAt(beforeTraining(30 * HOUR_MS))
  const { router, context, audited } = await build({ announced: false })

  const { training } = await call(router.addTraining, EXTRA, context)
  await call(router.addTraining, { ...EXTRA, date: '2027-12-17' }, context)

  assert.deepEqual(training, { scheduledAt: at(2027, 6, 11, 10, 15), startsAt: at(2027, 6, 11, 10, 15), location: { name: 'Beach' }, season: 'summer', state: 'extra' })
  const extras = (await call(router.trainings, undefined, context)).filter(({ state }) => state === 'extra')
  assert.deepEqual(extras.map(({ startsAt, announceable }) => [startsAt, announceable]), [[at(2027, 6, 11, 10, 15), true], [at(2027, 12, 17, 10, 15), true]])
  const entries = await audited()
  assert.deepEqual(entries.map(({ action }) => action), ['addTraining', 'addTraining'])
  assert.ok(JSON.stringify(entries[0]?.after).includes('Beach'))
})

test('a training is not added in the past, on a day that has one, on a date that does not exist, nor by a guest', async () => {
  startAt(beforeTraining(30 * HOUR_MS))
  const { router, context, audited } = await build({ announced: false })
  await call(router.addTraining, EXTRA, context)
  const before = await call(router.trainings, undefined, context)
  const refusedWith = (code: string, input: typeof EXTRA, caller = context) =>
    assert.rejects(call(router.addTraining, input, caller), (error: ORPCError<string, unknown>) => error.code === code)

  await refusedWith('BAD_REQUEST', { ...EXTRA, date: '2027-06-07' })
  // A weekly one that day, then the extra one above, at another time
  await refusedWith('BAD_REQUEST', { ...EXTRA, date: '2027-06-09' })
  await refusedWith('BAD_REQUEST', { ...EXTRA, time: '18:00' })
  await refusedWith('BAD_REQUEST', { ...EXTRA, date: '2027-02-30' })
  await refusedWith('BAD_REQUEST', { ...EXTRA, date: '2027-06-12', location: { name: ' ' } })
  await refusedWith('FORBIDDEN', { ...EXTRA, date: '2027-06-12' }, as('guest'))

  assert.deepEqual(await call(router.trainings, undefined, context), before)
  assert.equal((await audited()).length, 1)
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

test('a month\'s trainings are those recorded before today, then the planned ones, cancelled and extra ones included', async () => {
  startAt(at(2027, 6, 9, 12))
  const { router, context, attendance } = await build()
  // Held on a Friday, when the schedule was another one; the planned Sunday 2027-06-06 has no record
  const record = { season: 'summer' as const, location: 'Old park', thumbsUp: 9, needed: 8, outcome: 'held' as const }
  await attendance.record([{ ...record, trainingAt: at(2027, 5, 28, 18, 0) }, { ...record, trainingAt: at(2027, 6, 4, 18, 0) }])
  await call(router.cancelTraining, { scheduledAt: LATER, reason: 'Test game' }, context)
  await call(router.addTraining, { date: '2027-06-18', time: '17:00', location: { name: 'Lake' } }, context)

  const june = await call(router.monthTrainings, { month: '2027-06' }, as('user'))

  assert.deepEqual(june.map(({ startsAt }) => startsAt.getDate()), [4, 9, 13, 16, 18, 20, 23, 27, 30])
  assert.deepEqual(june.filter(({ cancelled }) => cancelled).map(({ startsAt, cancelReason }) => [startsAt, cancelReason]), [[LATER, 'Test game']])
  assert.deepEqual([june[0].location.name, june[4].location.name], ['Old park', 'Lake'])
  await assert.rejects(call(router.monthTrainings, { month: '2027-13' }, as('user')))
})

test('everyone gets their own attendance only, and a guest none', async () => {
  startAt(beforeTraining(20 * HOUR_MS))
  const { router, attendance, storedPosts } = await build()
  const { teamChat } = config.telegram
  const trainingAt = at(2027, 6, 2, 19, 30)
  await attendance.record([{ trainingAt, season: 'summer', location: 'Park', thumbsUp: 1, needed: 8, outcome: 'lowAttendance' }])
  await storedPosts.recordSent(teamChat, { trainingAt, post: 'announcement', messageId: 900, sentAt: at(2027, 6, 1, 19, 30) })
  await storedPosts.recordReaction(teamChat, { messageId: 900, actor: 'user:7', thumbsUp: true })
  const joinedOf = async (caller: Caller) => {
    const { mine, records } = await call(router.attendance, { year: 2027 }, caller)
    return [mine?.joined, ...records.map(({ joined }) => joined)]
  }

  assert.deepEqual(await joinedOf(as('user', '7')), [1, true])
  assert.deepEqual(await joinedOf(as('admin', '8')), [0, false])
  assert.deepEqual(await joinedOf(as('guest', 'guest')), [undefined, null])
})

test('an id the bank lacks is NOT_FOUND', async () => {
  startAt(beforeTraining(20 * HOUR_MS))
  const { router, context } = await build()

  await assert.rejects(call(router.quizQuestion, { id: 'nope' }, context), (error: ORPCError<string, unknown>) => error.code === 'NOT_FOUND')
})

const [QUESTION] = QUIZ_QUESTIONS
const EXTRA = { date: '2027-06-11', time: '10:15', location: { name: 'Beach' } }
const TOURNAMENT = { name: 'Cup', startDate: '2027-07-03', endDate: '2027-07-04', location: 'Berlin', applicantIds: [1] }
const TACTIC = { title: 'Zone', side: 'defence' as const, modes: ['indoor' as const], summary: 'Trap them', description: 'Force right', goals: [], roles: [], aliases: [], media: [], links: [] }
const ARCHIVE = { kind: 'archive' as const, id: QUESTION?.id ?? '', baseVersion: 1 }

// The lowest role each procedure answers, whether a guest may call it too, and an input it takes: a procedure missing here does not compile
const ACCESS: Record<keyof typeof contract, { needs: Role; guest?: true; input?: unknown }> = {
  me: { needs: 'user', guest: true },
  overview: { needs: 'user', guest: true },
  attendance: { needs: 'user', guest: true, input: { year: 2027 } },
  quizProgress: { needs: 'user', guest: true },
  quizQuestions: { needs: 'user', guest: true },
  quizQuestion: { needs: 'user', guest: true, input: { id: 'nope' } },
  quizDraft: { needs: 'user', guest: true, input: { id: 'nope' } },
  submitQuizChange: { needs: 'user', input: ARCHIVE },
  quizRequests: { needs: 'user', guest: true },
  removeMyQuizFlag: { needs: 'user', input: { id: 'nope' } },
  reviewQuizRequest: { needs: 'trainer', input: { id: 1, decision: 'approve' } },
  trainings: { needs: 'trainer', guest: true },
  announceTraining: { needs: 'trainer', input: { scheduledAt: TRAINING } },
  cancelTraining: { needs: 'trainer', input: { scheduledAt: TRAINING } },
  moveTraining: { needs: 'trainer', input: { scheduledAt: TRAINING, time: '20:15' } },
  undoOverride: { needs: 'trainer', input: { scheduledAt: TRAINING } },
  usualTraining: { needs: 'trainer', guest: true, input: { date: '2027-06-11' } },
  monthTrainings: { needs: 'user', guest: true, input: { month: '2027-06' } },
  sharedCalendarLink: { needs: 'user', guest: true },
  addTraining: { needs: 'trainer', input: EXTRA },
  trainerSettings: { needs: 'trainer', guest: true },
  updateTrainerSettings: { needs: 'trainer', input: { ...config.team, version: 'opened' } },
  botSettings: { needs: 'admin' },
  updateBotSettings: { needs: 'admin', input: { ...config.team, version: 'opened' } },
  tournaments: { needs: 'user', guest: true },
  tournamentMembers: { needs: 'user', guest: true },
  addTournament: { needs: 'user', input: { details: TOURNAMENT, withAnswers: true } },
  updateTournament: { needs: 'user', input: { id: 1, baseVersion: 1, details: TOURNAMENT } },
  setTournamentStatus: { needs: 'user', input: { id: 1, status: 'applied' } },
  setAvailability: { needs: 'user', input: { id: 1, availability: 'out' } },
  addPickup: { needs: 'user', input: { id: 1, name: 'Kim', availability: 'in', matching: 'fmp' } },
  removePickup: { needs: 'user', input: { playerId: 1 } },
  deleteTournament: { needs: 'trainer', input: { id: 1 } },
  tactics: { needs: 'user', guest: true },
  addTactic: { needs: 'user', input: TACTIC },
  updateTactic: { needs: 'user', input: { id: 1, baseVersion: 1, details: TACTIC } },
  deleteTactic: { needs: 'trainer', input: { id: 1 } }
}
const ALLOWED: Record<Role, Role[]> = { user: ['user', 'trainer', 'admin'], trainer: ['trainer', 'admin'], admin: ['admin'] }
const SIGNED_OUT: Caller = { context: { authentication: { refused: 'unauthenticated' } } }

test('each procedure answers the roles it is for, refuses the others, and anyone signed out', async () => {
  startAt(beforeTraining(20 * HOUR_MS))
  const { router } = await build()

  for (const [name, { needs, guest = false, input }] of Object.entries(ACCESS)) {
    // The library boundary: each procedure has its own input type
    const outcomeFor = async (caller: Caller) =>
      await call(router[name as keyof typeof contract] as never, input as never, caller).then(() => 'answered', (error: ORPCError<string, unknown>) => error.code)
    assert.equal(await outcomeFor(SIGNED_OUT), 'UNAUTHORIZED', name)
    for (const role of ROLES) {
      const outcome = await outcomeFor(as(role))
      assert.equal(outcome === 'FORBIDDEN', !ALLOWED[needs].includes(role), `${name} as ${role}: ${outcome}`)
    }
    const forGuest = await outcomeFor(as('guest'))
    assert.equal(forGuest !== 'FORBIDDEN', guest, `${name} as guest: ${forGuest}`)
  }
})

test('me names what the role may do, and nothing above it', async () => {
  const { router } = await build()
  const permissions = async (role: Role) => (await call(router.me, undefined, as(role))).permissions

  assert.ok(!(await permissions('user')).includes('reviewQuizChanges'))
  assert.ok((await permissions('trainer')).includes('reviewQuizChanges'))
  assert.ok(!(await permissions('trainer')).includes('editBotSettings'))
  assert.ok((await permissions('admin')).includes('reviewQuizChanges'))
  assert.ok((await permissions('admin')).includes('editBotSettings'))
})

test('a guest sees exactly what a trainer sees', async () => {
  startAt(beforeTraining(20 * HOUR_MS))
  const { router } = await build()
  await call(router.submitQuizChange, ARCHIVE, as('user', '11'))
  const seenBy = async (role: PanelUser['role']) => ({
    permissions: (await call(router.me, undefined, as(role))).permissions,
    overview: await call(router.overview, undefined, as(role)),
    trainings: await call(router.trainings, undefined, as(role)),
    settings: await call(router.trainerSettings, undefined, as(role)),
    requests: await call(router.quizRequests, undefined, as(role))
  })

  const seen = await seenBy('guest')
  assert.equal(seen.requests.length, 1)
  assert.deepEqual(seen, await seenBy('trainer'))
})

test('only admins get the health, the version and the start time with the overview', async () => {
  startAt(beforeTraining(20 * HOUR_MS))
  const { router } = await build()

  for (const role of ['guest', 'user', 'trainer'] as const) assert.equal((await call(router.overview, undefined, as(role))).bot, null)
  assert.equal((await call(router.overview, undefined, as('admin'))).bot?.version, '9.9.9')
})

test('each half of the settings holds nothing of the other', async () => {
  startAt(beforeTraining(20 * HOUR_MS))
  const { router } = await build()

  const { llmEnabled, purge, ...trainer } = config.team
  const { version: trainerVersion, ...trainerSettings } = await call(router.trainerSettings, undefined, as('trainer'))
  const { version: botVersion, ...botSettings } = await call(router.botSettings, undefined, as('admin'))
  assert.deepEqual(trainerSettings, { ...trainer, trainingBreak: undefined })
  assert.deepEqual(botSettings, { llmEnabled, purge, sharedCalendarLink: undefined })
  assert.notEqual(trainerVersion, botVersion)
})

test('a user sees their own change requests with the reason of a rejection, not those of others; a trainer sees all', async () => {
  startAt(beforeTraining(20 * HOUR_MS))
  const { router } = await build()
  const mine = await call(router.submitQuizChange, ARCHIVE, as('user', '11'))
  await call(router.submitQuizChange, ARCHIVE, as('user', '12'))
  assert.ok('requested' in mine)

  await call(router.reviewQuizRequest, { id: mine.requested, decision: 'reject', reason: 'Still asked' }, as('trainer'))

  const seen = await call(router.quizRequests, undefined, as('user', '11'))
  assert.deepEqual(seen.map(({ id, status, reason }) => ({ id, status, reason })), [{ id: mine.requested, status: 'rejected', reason: 'Still asked' }])
  assert.equal((await call(router.quizRequests, undefined, as('trainer'))).length, 2)
})

test('a person takes back their own flag only, a trainer too, and the audit log does not keep who flagged', async () => {
  startAt(beforeTraining(20 * HOUR_MS))
  const { router, flags, audited } = await build()
  const flag = { questionId: ARCHIVE.id, reason: 'typo' as const, flaggedAt: at(2027, 5, 1, 20, 0) }
  await flags.record(flag, '11')
  await flags.record({ ...flag, questionId: 'another' }, '11')
  await flags.record({ ...flag, reason: 'unclear' }, '12')

  await assert.rejects(call(router.removeMyQuizFlag, { id: ARCHIVE.id }, as('trainer', '13')), { code: 'BAD_REQUEST' })
  assert.equal((await flags.flags()).length, 3)

  await call(router.removeMyQuizFlag, { id: ARCHIVE.id }, as('user', '11'))
  assert.deepEqual((await flags.ofQuestion(ARCHIVE.id, '12')).map(({ reason, mine }) => ({ reason, mine })), [{ reason: 'unclear', mine: true }])
  assert.equal((await flags.ofQuestion('another', '11')).length, 1)
  assert.deepEqual(await audited(), [])
})

test('a trainer\'s own quiz change applies at once', async () => {
  startAt(beforeTraining(20 * HOUR_MS))
  const { router } = await build()

  assert.deepEqual(await call(router.submitQuizChange, ARCHIVE, as('trainer')), { applied: ARCHIVE.id })
})
