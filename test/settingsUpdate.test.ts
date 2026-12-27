import './helpers/testEnv'
import { test, afterEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import { type ORPCError, call } from '@orpc/server'
import { apiRouter } from '#adapters/api/router'
import { auditLog } from '#adapters/db/auditLog'
import { extraTrainings as extraRows } from '#adapters/db/extraTrainings'
import { tournamentRows } from '#adapters/db/tournaments'
import { tournaments } from '#tournament/application/tournaments'
import { quizChanges } from '#adapters/db/quizChanges'
import { quizFlags } from '#adapters/db/quizFlags'
import { quizEdits } from '#quiz/application/edits'
import { flagRemoval } from '#quiz/application/flag'
import { teamSettings } from '#adapters/db/teamSettings'
import { startSchedule } from '#adapters/scheduler/schedule'
import { senderFor } from '#adapters/telegram/sender'
import { CANCEL_AFTER_REMINDER, type TeamSettings } from '#config/teamSettings'
import { updateSettings } from '#panel/application/settings'
import { announcer } from '#training/application/announcer'
import { extraTrainings } from '#training/application/extraTrainings'
import { settingsConflict, trainingOverrides } from '#training/application/overrides'
import { trainingState, trainingStatus, trainingsAhead } from '#training/application/status'
import { trainingCalendar } from '#training/domain/calendar'
import { isKeyRequest } from './helpers/posts'
import { EMOJIS } from '#shared/emojis'
import { formatIsoDay } from '#shared/formatters'
import { makeFakeBot } from './fakes/bot'
import { TRAINING_POST_ID, makeFakeOverrideStore, makeFakeTrainingHistory, makeFakeTrainingStore } from './fakes/trainingHistory'
import { makeFakeRulesQuiz } from './fakes/rulesQuiz'
import { migratedDatabase } from './helpers/database'
import { HOUR_MS, MINUTE_MS, advance, startAt } from './helpers/clock'
import { SUMMER_TRAINING, at, beforeTraining } from './fixtures/dates'
import { testConfig } from './fixtures/config'
import { attendanceMonitor, templateMessages } from './attendanceMonitor'

const config = testConfig()
const TEAM_CHAT = config.telegram.teamChat.chatId
const as = (role: 'trainer' | 'admin') => ({ context: { authentication: { user: { telegramId: '2', name: 'Alex', role } } } })
const WEDNESDAY = 3
const LATER_MINUTES = 15

/** The team settings with the Wednesday practice `LATER_MINUTES` later, and the reminder an hour earlier. */
const later = (settings: TeamSettings): TeamSettings => {
  const { summer } = settings.seasons
  const practices = summer.practices.map(practice => practice.day === WEDNESDAY ? { ...practice, time: { hour: practice.time.hour, minute: practice.time.minute + LATER_MINUTES } } : practice)
  return { ...settings, trainingBreak: undefined, attendance: { ...settings.attendance, reminderHoursBefore: settings.attendance.reminderHoursBefore + 1 }, seasons: { ...settings.seasons, summer: { ...summer, practices } } }
}

/** A trainer's save of settings opened just now. */
const save = async (router: Awaited<ReturnType<typeof build>>['router'], settings: TeamSettings) =>
  await call(router.updateTrainerSettings, { ...settings, version: (await call(router.trainerSettings, undefined, as('trainer'))).version }, as('trainer'))

const build = async ({ withRulesChat = true, announced = false } = {}) => {
  const bot = makeFakeBot()
  const database = await migratedDatabase()
  const store = teamSettings(database)
  await store.load(config.team)
  const overrideStore = makeFakeOverrideStore()
  const extraStore = extraRows(database)
  const calendar = trainingCalendar(store.current, overrideStore.all, extraStore.all)
  const messages = templateMessages(config)
  const posts = makeFakeTrainingStore()
  if (announced) await posts.recordSent(config.telegram.teamChat, { trainingAt: SUMMER_TRAINING.at, post: 'announcement', messageId: TRAINING_POST_ID, sentAt: new Date() })
  const attendance = attendanceMonitor({ config, api: bot.api, settings: store.current, calendar, messages, history: makeFakeTrainingHistory({ postId: announced ? TRAINING_POST_ID : undefined }), store: posts })
  const trainingAnnouncer = announcer({ config, settings: store.current, messages, attendance, messenger: senderFor(bot.api), store: posts })
  const schedule = startSchedule({
    config, calendar, announcer: trainingAnnouncer, attendance,
    rulesQuiz: makeFakeRulesQuiz(), messenger: senderFor(bot.api), purgeTrainings: async () => {}, recordAttendance: async () => {}, remindOfDeadlines: async () => {}, syncCalendar: async () => {}
  })
  const saveSettings = updateSettings({
    store, audit: auditLog(database), conflict: settingsConflict({ calendar, store: overrideStore, extras: extraStore, attendance }),
    rearm: async now => { await schedule.practiceTimesChanged(); await attendance.armNextChecks(now) }, rulesChat: withRulesChat ? config.rulesChat : undefined
  })
  const router = apiRouter({
    config, settings: store.current, status: trainingStatus(calendar, attendance, store.current), stateOf: trainingState(calendar), trainingsAhead: trainingsAhead(calendar), trainingsOfMonth: async () => { throw new Error('not read here') }, attendance, announceOnce: trainingAnnouncer.announceOnce,
    overrides: trainingOverrides({ config, calendar, store: overrideStore, attendance, messenger: senderFor(bot.api) }), extras: extraTrainings({ calendar, store: extraStore, practiceTimesChanged: schedule.practiceTimesChanged }), audit: auditLog(database),
    settingsStore: store, updateSettings: saveSettings, hasJoined: async () => false, attendanceYear: async () => { throw new Error('not read here') }, quizCatalog: { list: async () => { throw new Error('not read here') }, question: async () => undefined, latest: async () => undefined, card: async () => undefined, progress: async () => { throw new Error('not read here') } },
    quizEdits: quizEdits({ store: quizChanges(database), record: auditLog(database), notices: [], report: async () => {} }), removeFlag: flagRemoval(quizFlags(database)), rulesQuiz: { answerDue: () => undefined }, nextTraining: { mode: () => 'outdoor' },
    dependencies: async () => ({}), startedAt: new Date(), version: '9.9.9', tournaments: tournaments({ store: tournamentRows(database), record: auditLog(database), chat: undefined, settings: () => testConfig().team.tournaments, report: async () => {}, panelUrl: new URL('https://panel.example') }),
    tactics: { all: async () => [], add: async () => ({ id: 1, teamTold: 'told' }), update: async () => ({ id: 1 }), remove: async () => ({ id: 1 }) }
  })
  const announcements = () => bot.sentTo(TEAM_CHAT).filter(({ text }) => text.includes(EMOJIS.THUMBS_UP) && !isKeyRequest(text))
  return { router, store, calendar, attendance, schedule, announcements, audited: async () => await database.auditEntry.findMany() }
}

afterEach(() => { mock.timers.reset() })

test('a save applies at the next decision: the cron moves to the new practice time and the checks follow, without a restart', async () => {
  startAt(beforeTraining(30 * HOUR_MS))
  const { router, store, calendar, attendance, schedule, announcements } = await build()

  await save(router, later(store.current()))
  const training = calendar.nextTraining(new Date())
  await advance(6 * HOUR_MS)

  assert.equal(announcements().length, 0)
  await advance(LATER_MINUTES * MINUTE_MS)
  assert.equal(announcements().length, 1)
  assert.equal(training.startsAt.getTime(), SUMMER_TRAINING.at.getTime() + LATER_MINUTES * MINUTE_MS)
  const reminder = attendance.checksOf(training).attendanceReminder
  assert.ok(reminder?.state === 'armed' && reminder.at.getTime() === training.startsAt.getTime() - (config.team.attendance.reminderHoursBefore + 1) * HOUR_MS)
  await schedule.stop()
})

test('a save stores the settings and records one audit entry with before and after', async () => {
  startAt(beforeTraining(30 * HOUR_MS))
  const { router, store, schedule, audited } = await build()
  const next = later(store.current())

  await save(router, next)

  assert.deepEqual(store.current(), next)
  const entries = await audited()
  assert.equal(entries.length, 1)
  assert.equal(entries[0]?.action, 'updateSettings')
  assert.notDeepEqual(entries[0]?.before, entries[0]?.after)
  await schedule.stop()
})

test('an invalid value is refused with the message the bot gives, nothing stored nor audited', async () => {
  startAt(beforeTraining(30 * HOUR_MS))
  const { router, store, schedule, audited } = await build()
  const before = store.current()
  const invalid = { ...before, attendance: { ...before.attendance, reminderHoursBefore: 1, cancelHoursBefore: 2 } }

  await assert.rejects(save(router, invalid), (error: ORPCError<string, { issues: { message: string }[] }>) =>
    error.code === 'BAD_REQUEST' && error.data.issues.some(({ message }) => message === CANCEL_AFTER_REMINDER.message))

  assert.deepEqual(store.current(), before)
  assert.equal((await audited()).length, 0)
  await schedule.stop()
})

test('without a rules chat, turning the quiz on is refused, nothing stored nor audited; one already on keeps no other setting from being saved', async () => {
  startAt(beforeTraining(30 * HOUR_MS))
  const { router, store, schedule, audited } = await build({ withRulesChat: false })
  const before = store.current()
  const quiz = (enabled: boolean) => ({ ...later(before), rulesQuiz: { ...before.rulesQuiz, enabled } })

  await save(router, quiz(true))
  await save(router, quiz(false))
  const off = store.current()
  assert.deepEqual(off, quiz(false))

  await assert.rejects(save(router, quiz(true)), refused)
  assert.deepEqual(store.current(), off)
  assert.equal((await audited()).length, 2)
  await schedule.stop()
})

test('a trainer\'s save leaves the bot settings as they are, even when it carries some', async () => {
  startAt(beforeTraining(30 * HOUR_MS))
  const { router, store, schedule } = await build()
  const before = store.current()

  await save(router, { ...later(before), llmEnabled: !before.llmEnabled } as TeamSettings)

  assert.equal(store.current().llmEnabled, before.llmEnabled)
  assert.equal(store.current().attendance.reminderHoursBefore, before.attendance.reminderHoursBefore + 1)
  await schedule.stop()
})

test('a save of settings changed since they were opened is refused, nothing stored nor audited; the other half still saves', async () => {
  startAt(beforeTraining(30 * HOUR_MS))
  const { router, store, schedule, audited } = await build()
  const [opened, bot] = [await call(router.trainerSettings, undefined, as('trainer')), await call(router.botSettings, undefined, as('admin'))]
  const { version } = await call(router.updateTrainerSettings, { ...opened, tactics: { postsEnabled: false } }, as('trainer'))
  const after = store.current()

  await assert.rejects(call(router.updateTrainerSettings, { ...opened, attendance: { ...opened.attendance, reminderHoursBefore: 5 } }, as('trainer')), refused)
  assert.deepEqual(store.current(), after)
  assert.equal((await audited()).length, 1)

  await call(router.updateBotSettings, { ...bot, llmEnabled: !bot.llmEnabled }, as('admin'))
  await call(router.updateTrainerSettings, { ...opened, version }, as('trainer'))
  assert.equal(store.current().tactics.postsEnabled, opened.tactics.postsEnabled)
  await schedule.stop()
})

test('a break takes the weekly trainings of its days away, and is refused over an announced one; taken back, they return', async () => {
  startAt(beforeTraining(30 * HOUR_MS))
  const { router, store, calendar, schedule } = await build()
  const before = store.current()
  const [first, second, third] = calendar.upcoming(new Date(), 3)
  const over = (from: Date, to: Date) => ({ ...before, trainingBreak: { from: formatIsoDay(from), to: formatIsoDay(to) } })
  await call(router.announceTraining, { scheduledAt: first.scheduledAt }, as('trainer'))

  await assert.rejects(save(router, over(first.scheduledAt, second.scheduledAt)), refused)
  await save(router, over(second.scheduledAt, second.scheduledAt))
  assert.deepEqual(calendar.upcoming(new Date(), 2).map(({ scheduledAt }) => scheduledAt), [first.scheduledAt, third.scheduledAt])

  await save(router, before)
  assert.equal(store.current().trainingBreak, undefined)
  assert.deepEqual(calendar.upcoming(new Date(), 2)[1].scheduledAt, second.scheduledAt)
  await schedule.stop()
})

const refused = (error: ORPCError<string, unknown>) => error.code === 'BAD_REQUEST'

test('an admin sets how long training rows are kept and the shared calendar\'s public link, which members then get; emptied, the link is gone', async () => {
  startAt(beforeTraining(30 * HOUR_MS))
  const { router, store, schedule } = await build()
  const bot = await call(router.botSettings, undefined, as('admin'))
  const link = 'https://cloud.example/p/abc'

  const { version } = await call(router.updateBotSettings, { ...bot, purge: { enabled: true, retentionDays: 30 }, sharedCalendarLink: link }, as('admin'))
  assert.deepEqual(store.current().purge, { enabled: true, retentionDays: 30 })
  assert.equal(await call(router.sharedCalendarLink, undefined, as('trainer')), link)

  await call(router.updateBotSettings, { ...bot, purge: store.current().purge, version }, as('admin'))
  assert.equal(await call(router.sharedCalendarLink, undefined, as('trainer')), null)
  await assert.rejects(call(router.updateBotSettings, { ...bot, sharedCalendarLink: 'http://cloud.example/p/abc' }, as('admin')), refused)
  await schedule.stop()
})

test('a save that would drop an announced training, or change its place, is refused; any other still saves', async () => {
  startAt(beforeTraining(20 * HOUR_MS))
  const { router, store, schedule } = await build({ announced: true })
  const before = store.current()
  const { summer } = before.seasons
  const elsewhere = { ...before, seasons: { ...before.seasons, summer: { ...summer, location: { name: 'Beach' } } } }

  await assert.rejects(save(router, later(before)), refused)
  await assert.rejects(save(router, elsewhere), refused)
  assert.deepEqual(store.current(), before)

  const fewer = { ...before, seasons: { ...before.seasons, summer: { ...summer, minAttendance: summer.minAttendance - 1 } } }
  await save(router, fewer)
  assert.deepEqual(store.current(), { ...fewer, trainingBreak: undefined })
  await schedule.stop()
})

test('a save that would change the place of a training announced early, after the next two, is refused', async () => {
  startAt(beforeTraining(30 * HOUR_MS))
  const { router, store, calendar, schedule } = await build()
  const before = store.current()
  const { summer } = before.seasons
  const elsewhere = { ...before, seasons: { ...before.seasons, summer: { ...summer, location: { name: 'Beach' } } } }
  const fourth = calendar.upcoming(new Date(), 4)[3]

  await call(router.announceTraining, { scheduledAt: fourth.scheduledAt }, as('trainer'))

  await assert.rejects(save(router, elsewhere), refused)
  assert.deepEqual(store.current(), before)
  await schedule.stop()
})

test('a save that would bring a cancelled training back as a regular one is refused until the cancel is undone', async () => {
  startAt(beforeTraining(30 * HOUR_MS))
  const { router, store, schedule } = await build()
  const before = store.current()
  await call(router.cancelTraining, { scheduledAt: SUMMER_TRAINING.at }, as('trainer'))

  await assert.rejects(save(router, later(before)), refused)
  assert.deepEqual(store.current(), before)

  await call(router.undoOverride, { scheduledAt: SUMMER_TRAINING.at }, as('trainer'))
  await save(router, later(before))
  assert.deepEqual(store.current(), later(before))
  await schedule.stop()
})

test('a save that would put a weekly training on the day of an extra one is refused until that day is over', async () => {
  startAt(beforeTraining(30 * HOUR_MS))
  const { router, store, schedule } = await build()
  const before = store.current()
  const { summer } = before.seasons
  const withFriday = { ...before, seasons: { ...before.seasons, summer: { ...summer, practices: [...summer.practices, { day: 5, time: { hour: 19, minute: 0 } }] } } }
  await call(router.addTraining, { date: '2027-06-11', time: '10:15', location: { name: 'Beach' } }, as('trainer'))

  await assert.rejects(save(router, withFriday), refused)
  // Friday evening: the extra training is over, its day is not
  await advance(at(2027, 6, 11, 18).getTime() - Date.now())
  await assert.rejects(save(router, withFriday), refused)
  assert.deepEqual(store.current(), before)
  await save(router, later(before))

  await advance(6 * HOUR_MS)
  await save(router, withFriday)
  assert.deepEqual(store.current(), { ...withFriday, trainingBreak: undefined })
  await schedule.stop()
})

test('two changes at once leave one cron per time: one announcement', async () => {
  startAt(beforeTraining(24 * HOUR_MS + MINUTE_MS))
  const { schedule, announcements } = await build()

  await Promise.all([schedule.practiceTimesChanged(), schedule.practiceTimesChanged()])
  await advance(MINUTE_MS)

  assert.equal(announcements().length, 1)
  await schedule.stop()
})
