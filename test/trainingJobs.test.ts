import './helpers/testEnv'
import { type Training } from '#training/domain/calendar'
import { type TrainingOverride } from '#training/domain/overrides'
import { test, afterEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import type { Api } from 'grammy'
import * as templates from '#training/domain/templates'
import { type TrainingHistory, type TrainingStore } from '#training/ports'
import { sentPosts } from '#adapters/db/sentPosts'
import { migratedDatabase } from './helpers/database'
import { type AttendanceDeps, type AttendanceMonitor } from '#training/application/attendance'
import { announcer } from '#training/application/announcer'
import { POST_NAMES } from '#training/application/messages'
import { startSchedule } from '#adapters/scheduler/schedule'
import { timer } from '#adapters/scheduler/timer'
import { type CheckName, checkSkipReason } from '#training/domain/attendance'
import { isCancellationNotice, isKeyRequest } from './helpers/posts'
import { EMOJIS } from '#shared/emojis'
import { makeFakeBot } from './fakes/bot'
import { makeFakeTrainingHistory, TRAINING_POST_ID, type ChatHistory, makeFakeTrainingStore } from './fakes/trainingHistory'
import { makeFakeRulesQuiz } from './fakes/rulesQuiz'
import { SUMMER_TRAINING, at, beforeTraining } from './fixtures/dates'
import { HOUR_MS, MINUTE_MS, advance, startAt } from './helpers/clock'
import { type TeamChanges, calendarOf, calendarWith, cancelled, movedTo, practices, testConfig } from './fixtures/config'
import { senderFor } from '#adapters/telegram/sender'
import { QUIZ_PART_NAMES } from '#quiz/application/service'
import { attendanceMonitor, templateMessages } from './attendanceMonitor'

// testConfig keeps the default attendance timing: reminder 3h, cancellation 1h before the training
const config = testConfig()
const TEAM_CHAT = config.telegram.teamChat.chatId
const TRAINER_CHAT = config.telegram.trainerChat.chatId
const ADMIN_CHAT = config.telegram.adminChatId
const RETRY_DELAY_MS = 10 * MINUTE_MS
const ATTENDANCE = config.team.attendance
const THRESHOLD = config.team.seasons.summer.minAttendance

const attendanceFor = (bot: Api, reader: TrainingHistory, store: AttendanceDeps['store']) =>
  attendanceMonitor({ config, api: bot, history: reader, store })

/** A store in which the next training's checks already sent these posts. */
const storeWith = async (...posts: CheckName[]) => {
  const store = makeFakeTrainingStore()
  for (const post of posts) await store.recordSent(post === 'attendanceReminder' ? config.telegram.teamChat : config.telegram.trainerChat, { trainingAt: SUMMER_TRAINING.at, post, messageId: 1, sentAt: new Date() })
  return store
}

/** `history` scripts a training already announced, unless its `postId` is undefined; without one, only the rows of `store` tell. */
const build = ({ failingChat, history, team, store = makeFakeTrainingStore(), override }: { failingChat?: string; history?: Partial<ChatHistory>; team?: TeamChanges; store?: Pick<TrainingStore, 'recordSent' | 'hasSent'> & Pick<TrainingHistory, 'findAnnouncement'>; override?: (training: Training) => TrainingOverride } = {}) => {
  const botConfig = testConfig({}, team)
  const bot = makeFakeBot({ failingChat })
  const reader = makeFakeTrainingHistory({ postId: history ? TRAINING_POST_ID : undefined, ...history }, store)
  const quiz = makeFakeRulesQuiz()
  const calendar = calendarWith(botConfig, override)
  const messages = templateMessages(botConfig)
  const attendance = attendanceMonitor({ config: botConfig, api: bot.api, calendar, messages, history: reader, store })
  const trainingAnnouncer = announcer({ config: botConfig, settings: () => botConfig.team, messages, attendance, messenger: senderFor(bot.api), store })
  const announceNext = () => { const now = new Date(); return trainingAnnouncer.announce(calendar.nextTraining(now), now) }
  const purges: Date[] = []
  const purgeTrainings = async (now: Date) => { purges.push(now) }
  const recordings: Date[] = []
  const recordAttendance = async (now: Date) => { recordings.push(now) }
  const deadlineChecks: Date[] = []
  const remindOfDeadlines = async (now: Date) => { deadlineChecks.push(now) }
  const syncs: Date[] = []
  const syncCalendar = async (now: Date) => { syncs.push(now) }
  const start = () => { startSchedule({ config: botConfig, calendar, announcer: trainingAnnouncer, attendance, rulesQuiz: quiz, messenger: senderFor(bot.api), purgeTrainings, recordAttendance, remindOfDeadlines, syncCalendar }) }
  return { start, announceNext, announcer: trainingAnnouncer, calendar, attendance, bot, reader, quiz, purges, recordings, deadlineChecks, syncs }
}

afterEach(() => { mock.timers.reset() })

test('the cron tick the day before posts the announcement, key and trainer requests, then the quiz', async () => {
  startAt(beforeTraining(24 * HOUR_MS + 30_000))
  const { start, bot, quiz } = build()
  start()

  await advance(30_000)

  const [announcement, key, ...rest] = bot.sentTo(TEAM_CHAT)
  assert.equal(rest.length, 0)
  assert.ok(announcement.text.includes(EMOJIS.THUMBS_UP))
  assert.equal(isKeyRequest(announcement.text), false)
  assert.ok(isKeyRequest(key.text))
  assert.equal(bot.sentTo(TRAINER_CHAT).length, 1)
  assert.ok(bot.sentTo(TRAINER_CHAT)[0].text.includes(EMOJIS.THUMBS_UP))
  assert.deepEqual(quiz.calls, ['armAnswer', 'sendScheduled'])
})

test('a cron tick with no training tomorrow posts nothing', async () => {
  startAt(beforeTraining(48 * HOUR_MS + 30_000))
  const { start, bot, quiz } = build()
  start()

  await advance(30_000)

  assert.equal(bot.sent.length, 0)
  assert.deepEqual(quiz.calls, ['armAnswer'])
})

test('a restart just after the cron tick posts the announcement it missed, its requests and the quiz', async () => {
  startAt(beforeTraining(24 * HOUR_MS - 2 * MINUTE_MS))
  const { start, bot, quiz } = build()
  start()

  await advance(0)

  const [announcement, key, ...rest] = bot.sentTo(TEAM_CHAT)
  assert.equal(rest.length, 0)
  assert.ok(announcement.text.includes(EMOJIS.THUMBS_UP))
  assert.ok(isKeyRequest(key.text))
  assert.equal(bot.sentTo(TRAINER_CHAT).length, 1)
  assert.deepEqual(quiz.calls, ['armAnswer', 'sendScheduled'])
  assert.deepEqual(quiz.sinces, [beforeTraining(24 * HOUR_MS)])
})

test('a failed announcement leaves no row, so the next restart still sends it', async () => {
  startAt(beforeTraining(24 * HOUR_MS - 2 * MINUTE_MS))
  const store = makeFakeTrainingStore()
  const { start, bot } = build({ failingChat: TEAM_CHAT, store })
  start()
  await advance(0)
  assert.equal(store.rows.length, 0)

  bot.failingChat = undefined
  start()
  await advance(0)

  assert.deepEqual(store.rows.map(({ post }) => post), ['announcement', 'keyRequest', 'trainerRequest'])
})

test('a restart after the announcement sends only the requests that did not go out, then nothing more', async () => {
  startAt(beforeTraining(24 * HOUR_MS - 2 * MINUTE_MS))
  const store = makeFakeTrainingStore()
  await store.recordSent(config.telegram.teamChat, { trainingAt: beforeTraining(0), post: 'announcement', messageId: TRAINING_POST_ID, sentAt: beforeTraining(24 * HOUR_MS) })
  const { start, bot } = build({ store })

  start()
  await advance(0)
  start()
  await advance(0)

  assert.equal(bot.sentTo(TEAM_CHAT).length, 1)
  assert.ok(isKeyRequest(bot.sentTo(TEAM_CHAT)[0].text))
  assert.equal(bot.sentTo(TRAINER_CHAT).length, 1)
})

test('a restart past the reminder time no longer catches a missed announcement up', async () => {
  startAt(beforeTraining(2 * HOUR_MS))
  const { start, bot, quiz } = build()
  start()

  await advance(0)

  assert.equal(bot.sent.length, 0)
  assert.deepEqual(quiz.calls, ['armAnswer'])
})

test('the key request is skipped when the season disables it', async () => {
  startAt(beforeTraining(24 * HOUR_MS))
  const { announceNext, bot } = build({ team: { summer: { keyRequestEnabled: false } } })

  await announceNext()

  assert.equal(bot.sentTo(TEAM_CHAT).length, 1)
  assert.equal(bot.sent.some(message => isKeyRequest(message.text)), false)
})

test('the trainer request is skipped when it is off', async () => {
  startAt(beforeTraining(24 * HOUR_MS))
  const { announceNext, bot } = build({ team: { attendance: { ...ATTENDANCE, trainerRequestEnabled: false } } })

  await announceNext()

  assert.equal(bot.sentTo(TRAINER_CHAT).length, 0)
  assert.equal(bot.sentTo(TEAM_CHAT).length, 2)
})

test('with the training posts off, nothing goes out by itself; announced by hand, a training gets its posts but no reminder nor alert', async () => {
  startAt(beforeTraining(24 * HOUR_MS + 30_000))
  const { start, announcer: { announceOnce }, calendar, attendance, bot } = build({ history: { postId: undefined, thumbsUp: 1 }, team: { attendance: { ...ATTENDANCE, postsEnabled: false } } })
  start()
  await advance(30_000)
  await advance(RETRY_DELAY_MS)
  assert.deepEqual(bot.sent, [])

  const training = calendar.nextTraining(new Date())
  await announceOnce(training, new Date())
  assert.equal(attendance.checksOf(training).attendanceReminder?.state, 'skipped')
  await advance(24 * HOUR_MS)

  assert.equal(bot.sentTo(TEAM_CHAT).length, 2)
  assert.equal(bot.sentTo(TRAINER_CHAT).length, 1)
})

test('the quiz goes out the day before a training whatever keeps the announcement back: a failure, the posts off, a break', async () => {
  const kept: Array<Parameters<typeof build>[0]> = [
    { failingChat: TEAM_CHAT },
    { team: { attendance: { ...ATTENDANCE, postsEnabled: false } } },
    { team: { trainingBreak: { from: '2027-06-01', to: '2027-06-30' } } }
  ]
  for (const given of kept) {
    startAt(beforeTraining(24 * HOUR_MS + 30_000))
    const { start, bot, quiz } = build(given)
    start()
    await advance(30_000)
    assert.equal(bot.sentTo(TEAM_CHAT).length, 0)
    assert.deepEqual(quiz.calls, ['armAnswer', 'sendScheduled'])
    mock.timers.reset()
  }
})

test('a failed scheduled announcement is retried once, then one admin alert names it and the error', async () => {
  startAt(beforeTraining(24 * HOUR_MS + 30_000))
  const { start, bot } = build({ failingChat: TEAM_CHAT })
  start()

  await advance(30_000)
  assert.equal(bot.sentTo(ADMIN_CHAT).length, 0)
  await advance(RETRY_DELAY_MS)
  await advance(HOUR_MS)

  const [alert, ...rest] = bot.sentTo(ADMIN_CHAT)
  assert.equal(rest.length, 0)
  assert.ok(alert.text.includes(POST_NAMES.announcement))
  assert.ok(alert.text.includes('Telegram is down'))
  assert.equal(bot.sentTo(TRAINER_CHAT).length, 0)
})

test('a scheduled announcement that succeeds on retry posts every message and alerts nobody', async () => {
  startAt(beforeTraining(24 * HOUR_MS + 30_000))
  const { start, bot, quiz } = build({ failingChat: TEAM_CHAT })
  start()

  await advance(30_000)
  bot.failingChat = undefined
  await advance(RETRY_DELAY_MS)

  assert.equal(bot.sentTo(TEAM_CHAT).length, 2)
  assert.equal(bot.sentTo(TRAINER_CHAT).length, 1)
  assert.equal(bot.sentTo(ADMIN_CHAT).length, 0)
  assert.deepEqual(quiz.calls, ['armAnswer', 'sendScheduled'])
})

test('a failed trainer request alerts about it alone, and the attendance check is still armed', async () => {
  startAt(beforeTraining(24 * HOUR_MS + 30_000))
  const { start, bot } = build({ failingChat: TRAINER_CHAT, history: { postId: undefined, thumbsUp: 1 } })
  start()

  await advance(30_000)

  const [alert, ...rest] = bot.sentTo(ADMIN_CHAT)
  assert.equal(rest.length, 0)
  assert.ok(alert.text.includes(POST_NAMES.trainerRequest))
  for (const other of [POST_NAMES.announcement, POST_NAMES.keyRequest, QUIZ_PART_NAMES.quiz]) assert.equal(alert.text.includes(other), false)

  const [announcement] = bot.sentTo(TEAM_CHAT)
  await advance(21 * HOUR_MS)
  assert.ok(bot.sentTo(TEAM_CHAT).some(message => message.options.reply_to_message_id === announcement.messageId))
})

test('an announcement Telegram cannot parse is sent again as the template', async () => {
  startAt(beforeTraining(24 * HOUR_MS))
  const { announceNext, bot } = build()
  bot.rejectNextParse = true

  const report = await announceNext()

  const [announcement] = bot.sentTo(TEAM_CHAT)
  assert.equal(report.announcement.status, 'sent')
  assert.equal(announcement.text, templates.announcement(calendarOf(config).nextTraining(new Date()), new Date()))
  assert.equal(announcement.options.parse_mode, 'HTML')
})

test('the announcement arms the attendance check on the post it just sent', async () => {
  startAt(beforeTraining(24 * HOUR_MS))
  const { announceNext, bot } = build({ history: { postId: undefined, thumbsUp: 1 } })
  await announceNext()
  const [announcement] = bot.sentTo(TEAM_CHAT)
  const before = bot.sent.length

  await advance(21 * HOUR_MS)

  const [reminder, ...rest] = bot.sent.slice(before)
  assert.equal(rest.length, 0)
  assert.equal(reminder.options.reply_to_message_id, announcement.messageId)
})

test('below the threshold at reminder time, one reminder replies to the post', async () => {
  startAt(beforeTraining(4 * HOUR_MS))
  const { attendance, bot } = build({ history: { thumbsUp: THRESHOLD - 1 } })
  attendance.armNextChecks(new Date())

  await advance(HOUR_MS - 1)
  assert.equal(bot.sent.length, 0)
  await advance(1)

  assert.equal(bot.sent.length, 1)
  assert.equal(bot.sent[0].chatId, TEAM_CHAT)
  assert.equal(bot.sent[0].options.reply_to_message_id, TRAINING_POST_ID)
})

test('at the threshold, neither reminder nor cancellation is sent', async () => {
  startAt(beforeTraining(4 * HOUR_MS))
  const { attendance, bot } = build({ history: { thumbsUp: THRESHOLD } })
  attendance.armNextChecks(new Date())

  await advance(4 * HOUR_MS)

  assert.equal(bot.sent.length, 0)
})

test('the threshold comes from the season of the training', async () => {
  startAt(beforeTraining(4 * HOUR_MS))
  const { attendance, bot } = build({ history: { thumbsUp: 2 }, team: { summer: { minAttendance: 2 } } })
  attendance.armNextChecks(new Date())

  await advance(4 * HOUR_MS)

  assert.equal(bot.sent.length, 0)
})

test('a reminder already in the chat is not sent again', async () => {
  startAt(beforeTraining(4 * HOUR_MS))
  const { attendance, bot } = build({ history: {}, store: await storeWith('attendanceReminder') })
  attendance.armNextChecks(new Date())

  await advance(2 * HOUR_MS)

  assert.equal(bot.sent.length, 0)
})

test('below the threshold at cancellation time, one notice goes to the trainer chat only', async () => {
  startAt(beforeTraining(2 * HOUR_MS))
  const { attendance, bot } = build({ history: {}, store: await storeWith('attendanceReminder') })
  attendance.armNextChecks(new Date())

  await advance(2 * HOUR_MS)

  assert.equal(bot.sent.length, 1)
  assert.equal(bot.sent[0].chatId, TRAINER_CHAT)
  assert.ok(isCancellationNotice(bot.sent[0].text))
})

test('a reminder or a cancellation notice that fails tells the admins, with the error', async () => {
  for (const [failingChat, name] of [[TEAM_CHAT, POST_NAMES.attendanceReminder], [TRAINER_CHAT, POST_NAMES.cancellationNotice]] as const) {
    startAt(beforeTraining(4 * HOUR_MS))
    const { attendance, bot } = build({ failingChat, history: { thumbsUp: THRESHOLD - 1 } })
    attendance.armNextChecks(new Date())

    await advance(4 * HOUR_MS)

    const alerts = bot.sentTo(ADMIN_CHAT)
    assert.equal(alerts.length, 1)
    assert.ok(alerts[0].text.includes(name))
    assert.ok(alerts[0].text.includes('Telegram is down'))
    mock.timers.reset()
  }
})

test('a cancellation already in the trainer chat is not sent again', async () => {
  startAt(beforeTraining(2 * HOUR_MS))
  const { attendance, bot } = build({ history: {}, store: await storeWith('attendanceReminder', 'cancellationNotice') })
  attendance.armNextChecks(new Date())

  await advance(2 * HOUR_MS)

  assert.equal(bot.sent.length, 0)
})

test('no cancellation is sent when the alert is off', async () => {
  startAt(beforeTraining(2 * HOUR_MS))
  const { attendance, bot } = build({ history: {}, store: await storeWith('attendanceReminder'), team: { attendance: { ...ATTENDANCE, cancelNoticeEnabled: false } } })
  attendance.armNextChecks(new Date())

  await advance(2 * HOUR_MS)

  assert.equal(bot.sent.length, 0)
})

test('a missing training post never sends a reminder or a cancellation', async () => {
  startAt(beforeTraining(4 * HOUR_MS))
  const { attendance, bot } = build({ history: { postId: undefined } })
  attendance.armNextChecks(new Date())

  await advance(4 * HOUR_MS)

  assert.equal(bot.sent.length, 0)
})

test('a restart after the reminder time catches the reminder up once', async () => {
  startAt(beforeTraining(2 * HOUR_MS))
  const store = makeFakeTrainingStore()
  const { attendance, bot, reader } = build({ history: {}, store })
  attendance.armNextChecks(new Date())
  await advance(0)
  assert.equal(bot.sentTo(TEAM_CHAT).length, 1)

  attendanceFor(bot.api, reader, store).armNextChecks(new Date())
  await advance(30 * MINUTE_MS)

  assert.equal(bot.sentTo(TEAM_CHAT).length, 1)
})

test('a restart after both boundaries catches each up once', async () => {
  startAt(beforeTraining(30 * MINUTE_MS))
  const store = makeFakeTrainingStore()
  const { attendance, bot, reader } = build({ history: {}, store })
  attendance.armNextChecks(new Date())
  await advance(0)
  assert.equal(bot.sentTo(TEAM_CHAT).length, 1)
  assert.equal(bot.sentTo(TRAINER_CHAT).length, 1)

  attendanceFor(bot.api, reader, store).armNextChecks(new Date())
  await advance(20 * MINUTE_MS)

  assert.equal(bot.sent.length, 2)
})

test('re-arming replaces the pending checks instead of adding to them', async () => {
  startAt(beforeTraining(4 * HOUR_MS))
  const { attendance, bot } = build({ history: {} })
  attendance.armNextChecks(new Date())
  attendance.armNextChecks(new Date())

  await advance(HOUR_MS)

  assert.equal(bot.sent.length, 1)
})

test('a training moved earlier that already started arms no check', async () => {
  // The next practice is still today's 19:30 one, but an override moved it to 18:00
  startAt(beforeTraining(HOUR_MS))
  const { attendance, bot } = build({ history: {}, override: movedTo({ hour: 18, minute: 0 }) })
  attendance.armNextChecks(new Date())

  await advance(HOUR_MS)

  assert.equal(bot.sent.length, 0)
})

const MOVED = movedTo({ hour: 20, minute: 15 }, 'Beach')

test('a moved training is announced to team and trainers with its new place and time', async () => {
  startAt(beforeTraining(24 * HOUR_MS + 30_000))
  const { start, bot } = build({ override: MOVED })
  start()

  await advance(30_000)

  const [announcement] = bot.sentTo(TEAM_CHAT)
  assert.ok(announcement.text.includes('Beach'))
  assert.ok(announcement.text.includes('20:15'))
  assert.ok(bot.sentTo(TRAINER_CHAT)[0].text.includes('20:15'))
})

test('the checks of a moved training fire relative to its new start and quote it', async () => {
  startAt(beforeTraining(4 * HOUR_MS))
  const { attendance, bot } = build({ history: {}, override: MOVED })
  attendance.armNextChecks(new Date())

  // Regular 19:30 start: reminder due in 1h; moved to 20:15: in 1h45
  await advance(HOUR_MS)
  assert.equal(bot.sent.length, 0)
  await advance(45 * MINUTE_MS)
  assert.equal(bot.sentTo(TEAM_CHAT).length, 1)
  assert.ok(bot.sentTo(TEAM_CHAT)[0].text.includes('20:15'))

  await advance(2 * HOUR_MS)
  const [cancellation] = bot.sentTo(TRAINER_CHAT)
  assert.ok(isCancellationNotice(cancellation.text))
  assert.ok(cancellation.text.includes('Beach'))
  assert.ok(cancellation.text.includes('20:15'))
})

test('a training with a title is announced by it, with no trainer request', async () => {
  startAt(beforeTraining(24 * HOUR_MS + 30_000))
  const { start, bot } = build({ override: ({ scheduledAt }) => ({ trainingAt: scheduledAt, cancelled: false, title: 'Testspiel' }) })
  start()

  await advance(30_000)

  assert.ok(bot.sentTo(TEAM_CHAT)[0].text.includes('Testspiel'))
  assert.deepEqual(bot.sentTo(TRAINER_CHAT), [])
})

test('a cancelled training sends nothing to team or trainers, but the quiz still goes out', async () => {
  startAt(beforeTraining(24 * HOUR_MS + 30_000))
  const { start, bot, quiz } = build({ override: cancelled })
  start()

  await advance(30_000)
  await advance(24 * HOUR_MS)

  assert.deepEqual(bot.sent, [])
  assert.deepEqual(quiz.calls, ['armAnswer', 'sendScheduled'])
})

test('the count of the next training reports count, threshold and post', async () => {
  startAt(beforeTraining(4 * HOUR_MS))
  const { attendance: monitor } = build({ history: { thumbsUp: 5 } })

  const attendance = await monitor.countNext(new Date())

  assert.equal(attendance?.count, 5)
  assert.equal(attendance?.threshold, THRESHOLD)
  assert.equal(attendance?.announcementId, TRAINING_POST_ID)
})

test('once the training started, the next count finds no post until the next announcement', async () => {
  startAt(beforeTraining(24 * HOUR_MS))
  const { announceNext, attendance, bot } = build({ history: { postId: undefined } })
  await announceNext()
  assert.equal((await attendance.countNext(new Date()))?.announcementId, bot.sentTo(TEAM_CHAT)[0].messageId)

  await advance(25 * HOUR_MS)
  assert.equal(await attendance.countNext(new Date()), undefined)

  await announceNext()
  assert.equal((await attendance.countNext(new Date()))?.announcementId, bot.sentTo(TEAM_CHAT).at(-2)?.messageId)
})

// Tue 20:30 and Wed 19:00: the Tuesday 19:00 tick is for Wednesday, while Tuesday's training is still ahead
const CONSECUTIVE = { summer: { practices: practices('2:20:30,3:19:00') } }
const TUESDAY = at(2027, 6, 8, 20, 30)
const WEDNESDAY = at(2027, 6, 9, 19, 0)

test('with practices on consecutive days, the tick the day before announces the later training', async () => {
  startAt(new Date(WEDNESDAY.getTime() - 24 * HOUR_MS - 30_000))
  const { start, bot } = build({ team: CONSECUTIVE })
  start()

  await advance(30_000)

  const [announcement] = bot.sentTo(TEAM_CHAT)
  assert.ok(announcement.text.includes('19:00'))
  assert.equal(announcement.text.includes('20:30'), false)
  assert.ok(bot.sentTo(TRAINER_CHAT)[0].text.includes('19:00'))
})

test('with practices on consecutive days, each training checks the 👍 of its own announcement', async () => {
  startAt(new Date(TUESDAY.getTime() - 24 * HOUR_MS - 30_000))
  const { start, bot } = build({ team: CONSECUTIVE, history: { postId: undefined, thumbsUp: 1 } })
  start()
  await advance(30_000)
  const [tuesdayPost] = bot.sentTo(TEAM_CHAT)

  await advance(WEDNESDAY.getTime() - TUESDAY.getTime())
  const wednesdayPost = bot.sentTo(TEAM_CHAT).find(message => message.text.includes('19:00') && !message.options.reply_to_message_id)
  assert.ok(wednesdayPost)

  await advance(30 * MINUTE_MS)
  const [tuesdayCancellation] = bot.sentTo(TRAINER_CHAT).filter(message => isCancellationNotice(message.text))
  assert.ok(tuesdayCancellation.text.includes('20:30'))

  await advance(21 * HOUR_MS)
  const repliedTo = bot.sentTo(TEAM_CHAT).map(message => message.options.reply_to_message_id).filter(id => id !== undefined)
  assert.deepEqual(repliedTo, [tuesdayPost.messageId, wednesdayPost.messageId])
})

test('the check states follow the timers: armed for their time, then fired', async () => {
  startAt(beforeTraining(4 * HOUR_MS))
  const { attendance } = build({ history: { thumbsUp: THRESHOLD } })
  attendance.armNextChecks(new Date())
  const training = calendarOf(config).nextTraining(new Date())

  assert.deepEqual(attendance.checksOf(training), {
    attendanceReminder: { state: 'armed', at: beforeTraining(3 * HOUR_MS) },
    cancellationNotice: { state: 'armed', at: beforeTraining(HOUR_MS) }
  })

  await advance(HOUR_MS)
  assert.deepEqual(attendance.checksOf(training).attendanceReminder, { state: 'fired', at: beforeTraining(3 * HOUR_MS) })
  assert.equal(attendance.checksOf(training).cancellationNotice?.state, 'armed')
})

test('the checks of a cancelled training are skipped, and a training not announced yet has none armed', () => {
  startAt(beforeTraining(4 * HOUR_MS))
  const { attendance } = build({ history: {}, override: cancelled })
  attendance.armNextChecks(new Date())
  const calendar = calendarOf(config)
  const training = calendar.nextTraining(new Date())

  assert.equal(attendance.checksOf(training).attendanceReminder?.state, 'skipped')
  assert.equal(attendance.checksOf(training).cancellationNotice?.state, 'skipped')
  assert.deepEqual(attendance.checksOf(calendar.nextTraining(training.startsAt)), {})
})

test('a due check sends nothing once attendance reaches the threshold', () => {
  const training = calendarOf(config).nextTraining(at(2027, 6, 1))
  const reached = { count: training.minAttendance, threshold: training.minAttendance }

  assert.ok(checkSkipReason('attendanceReminder', training, reached, ATTENDANCE))
  assert.ok(checkSkipReason('cancellationNotice', training, reached, ATTENDANCE))
})

test('below the threshold both checks send, but the alert off keeps the cancellation notice back', () => {
  const training = calendarOf(config).nextTraining(at(2027, 6, 1))
  const below = { count: training.minAttendance - 1, threshold: training.minAttendance }
  const noNotice = { ...ATTENDANCE, cancelNoticeEnabled: false }

  assert.equal(checkSkipReason('attendanceReminder', training, below, ATTENDANCE), undefined)
  assert.equal(checkSkipReason('cancellationNotice', training, below, ATTENDANCE), undefined)
  assert.equal(checkSkipReason('attendanceReminder', training, below, noNotice), undefined)
  assert.ok(checkSkipReason('cancellationNotice', training, below, noNotice))
})

test('each check writes the row of the post it sends, in its chat, for its training', async () => {
  startAt(beforeTraining(4 * HOUR_MS))
  const store = makeFakeTrainingStore()
  const { attendance } = build({ store, history: {} })
  attendance.armNextChecks(new Date())
  const trainingAt = calendarOf(config).nextTraining(new Date()).startsAt

  await advance(4 * HOUR_MS)

  assert.deepEqual(store.rows.map(({ chatId, post, trainingAt: at }) => ({ chatId, post, at: at.getTime() })).sort((a, b) => a.post.localeCompare(b.post)), [
    { chatId: TEAM_CHAT, post: 'attendanceReminder', at: trainingAt.getTime() },
    { chatId: TRAINER_CHAT, post: 'cancellationNotice', at: trainingAt.getTime() }
  ])
})

test('a failed database write neither fails a post nor sends it again', async t => {
  startAt(beforeTraining(24 * HOUR_MS))
  t.mock.method(console, 'error', () => undefined)
  const { announceNext, bot } = build({ store: { findAnnouncement: async () => undefined, hasSent: async () => false, recordSent: async () => { throw new Error('database locked') } } })

  const report = await announceNext()
  await advance(RETRY_DELAY_MS)

  assert.deepEqual(Object.values(report).map(part => part.status), ['sent', 'sent', 'sent'])
  assert.equal(bot.sentTo(TEAM_CHAT).length, 2)
  assert.equal(bot.sentTo(TRAINER_CHAT).length, 1)
})

test('a restart after each check sends nothing twice', async () => {
  startAt(beforeTraining(2 * HOUR_MS))
  const bot = makeFakeBot()
  const stored = sentPosts(await migratedDatabase())
  const history: TrainingHistory = { ...stored, getThumbsUpCount: async () => 0 }
  let running: AttendanceMonitor | undefined
  // The old process is gone: its timers with it
  const restart = async () => {
    running?.stop()
    running = attendanceMonitor({ config, api: bot.api, history, store: stored })
    running.armNextChecks(new Date())
    for (let i = 0; i < 5; i++) await advance(0)
  }
  const trainingAt = calendarOf(config).nextTraining(new Date()).startsAt
  await stored.recordSent(config.telegram.teamChat, { trainingAt, post: 'announcement', messageId: TRAINING_POST_ID, sentAt: beforeTraining(24 * HOUR_MS) })

  await restart()
  await restart()
  await advance(HOUR_MS)
  for (let i = 0; i < 5; i++) await advance(0)
  await restart()
  running?.stop()

  assert.equal(bot.sentTo(TEAM_CHAT).length, 1)
  assert.equal(bot.sentTo(TEAM_CHAT)[0].options.reply_to_message_id, TRAINING_POST_ID)
  assert.equal(bot.sentTo(TRAINER_CHAT).length, 1)
})

test('attendance is recorded at startup before the purge, then every hour', async () => {
  startAt(at(2027, 6, 9, 21, 59))
  const { start, recordings, purges } = build()
  start()
  await advance(0)
  assert.equal(recordings.length, 1)
  assert.equal(purges.length, 1)

  await advance(MINUTE_MS)
  assert.equal(recordings.length, 2)
  assert.deepEqual(recordings[1], at(2027, 6, 9, 22, 0))
})

const inTeamAndTrainerChats = (bot: ReturnType<typeof makeFakeBot>) => bot.sentTo(TEAM_CHAT).length + bot.sentTo(TRAINER_CHAT).length
const DAY_MS = 24 * HOUR_MS

test('a training announced 3 days ahead gets nothing again the day before but the quiz, a restart in between or not', async () => {
  for (const restarted of [false, true]) {
    startAt(beforeTraining(3 * DAY_MS))
    const store = makeFakeTrainingStore()
    const history = { postId: undefined, thumbsUp: 1 }
    const first = build({ store, history })
    await first.announcer.announceOnce(first.calendar.nextTraining(new Date()), new Date())
    assert.equal(inTeamAndTrainerChats(first.bot), 3)
    assert.ok(first.bot.sentTo(TEAM_CHAT).every(({ text }) => text.includes('Wednesday, Jun 9')))
    const [announcement] = first.bot.sentTo(TEAM_CHAT)

    if (restarted) first.attendance.stop()
    const running = restarted ? build({ store, history }) : first
    const alreadySent = running.bot.sent.length
    running.start()
    await advance(2 * DAY_MS)
    assert.equal(running.bot.sent.length, alreadySent)
    assert.deepEqual(running.quiz.calls, ['armAnswer', 'sendScheduled'])

    await advance(21 * HOUR_MS)
    const [reminder, ...others] = running.bot.sentTo(TEAM_CHAT).slice(restarted ? 0 : 2)
    assert.equal(others.length, 0)
    assert.equal(reminder.options.reply_to_message_id, announcement.messageId)
    await advance(2 * HOUR_MS)
    assert.equal(running.bot.sentTo(TRAINER_CHAT).filter(({ text }) => isCancellationNotice(text)).length, 1)
    running.attendance.stop()
    mock.timers.reset()
  }
})

test('a restart arms the checks of every training announced early, not only the next two, and knows its announcement', async () => {
  startAt(beforeTraining(3 * DAY_MS))
  const store = makeFakeTrainingStore()
  const first = build({ store })
  const [next, , third, fourth] = first.calendar.upcoming(new Date(), 4)
  await first.announcer.announceOnce(next, new Date())
  await first.announcer.announceOnce(fourth, new Date())

  const { attendance } = build({ store })
  await attendance.armNextChecks(new Date())

  assert.equal(attendance.checksOf(fourth).attendanceReminder?.state, 'armed')
  assert.deepEqual(attendance.checksOf(third), {})
  assert.ok(attendance.isCountable(next, new Date()))
})

test('a retry after someone announced the training by hand sends nothing again', async () => {
  startAt(beforeTraining(DAY_MS + 30_000))
  const { start, announcer: { announceOnce }, calendar, bot } = build({ failingChat: TEAM_CHAT })
  start()
  await advance(30_000)
  bot.failingChat = undefined
  await announceOnce(calendar.nextTraining(new Date()), new Date())
  assert.equal(inTeamAndTrainerChats(bot), 3)

  await advance(RETRY_DELAY_MS)

  assert.equal(inTeamAndTrainerChats(bot), 3)
  assert.equal(bot.sentTo(ADMIN_CHAT).length, 0)
})

test('the run the day before sends only the requests of a training /send_to_team announced, and arms its checks', async () => {
  // Sunday's training is the next one at startup: only its checks are armed then
  startAt(at(2027, 6, 6, 18, 0))
  const { start, announcer: { postAnnouncement }, calendar, attendance, bot } = build({ history: { postId: undefined, thumbsUp: THRESHOLD } })
  start()
  await advance(2 * HOUR_MS)
  const wednesday = calendar.nextTraining(new Date())
  await postAnnouncement(wednesday, new Date())

  await advance(beforeTraining(DAY_MS).getTime() - Date.now())

  const [announcement, key, ...rest] = bot.sentTo(TEAM_CHAT)
  assert.equal(rest.length, 0)
  assert.ok(announcement.text.includes(EMOJIS.THUMBS_UP))
  assert.ok(isKeyRequest(key.text))
  assert.equal(bot.sentTo(TRAINER_CHAT).length, 1)
  assert.equal(attendance.checksOf(wednesday).attendanceReminder?.state, 'armed')
})

test('when the database cannot say whether a training is announced, nothing is sent but the quiz, then the retry announces it', async () => {
  startAt(beforeTraining(DAY_MS + 30_000))
  const store = makeFakeTrainingStore()
  let locked = true
  const { start, quiz, bot } = build({ history: { postId: undefined }, store: { ...store, findAnnouncement: async (...asked) => { if (locked) throw new Error('database locked'); return await store.findAnnouncement(...asked) } } })
  start()

  await advance(30_000)
  assert.equal(inTeamAndTrainerChats(bot), 0)
  assert.deepEqual(quiz.calls, ['armAnswer', 'sendScheduled'])

  locked = false
  await advance(RETRY_DELAY_MS)
  assert.equal(inTeamAndTrainerChats(bot), 3)
})

test('a check armed weeks ahead waits for its time, past the longest wait of setTimeout', async () => {
  let fired = false
  const cancel = timer(new Date(Date.now() + 30 * DAY_MS), () => { fired = true })
  await new Promise(resolve => setTimeout(resolve, 20))
  cancel()
  assert.equal(fired, false)

  startAt(new Date())
  timer(new Date(Date.now() + 30 * DAY_MS), () => { fired = true })
  await advance(30 * DAY_MS - 1)
  assert.equal(fired, false)
  await advance(1)
  assert.equal(fired, true)
})

test('the training purge runs at startup, then each Monday at 04:30', async () => {
  // A Sunday, 04:30 in TZ
  startAt(at(2026, 12, 13, 4, 30))
  const { start, purges } = build()
  start()
  await advance(0)
  assert.equal(purges.length, 1)

  await advance(24 * HOUR_MS - 1)
  assert.equal(purges.length, 1)
  await advance(1)
  assert.equal(purges.length, 2)
  assert.equal(purges[1].getDay(), 1)
})

test('with practices on consecutive days, a restart between both announcements and the first training keeps the checks of each', async () => {
  // Wed 19:30 and Thu 19:30: 30 min before the first, a later practice time has already announced the second
  startAt(at(2027, 6, 9, 19, 0))
  const botConfig = testConfig({}, { summer: { practices: practices('3:19:30,4:18:30') } })
  const calendar = calendarOf(botConfig)
  const attendance = attendanceMonitor({ config: botConfig, api: makeFakeBot().api, calendar })

  attendance.armNextChecks(new Date())

  const [first, second, third] = calendar.upcoming(new Date(), 3).map(training => attendance.checksOf(training).attendanceReminder?.state)
  assert.equal(first, 'armed')
  assert.equal(second, 'armed')
  assert.equal(third, undefined)
})

test('a startup past 10:00 checks the tournament deadlines, as the morning run may have been missed', async () => {
  startAt(at(2027, 6, 9, 15, 0))
  const { start, deadlineChecks } = build()
  start()
  await advance(0)
  assert.deepEqual(deadlineChecks, [at(2027, 6, 9, 15, 0)])
})

test('the tournament deadlines are checked each day at 10:00, not at a startup before then', async () => {
  startAt(at(2027, 6, 9, 9, 59))
  const { start, deadlineChecks } = build()
  start()
  await advance(0)
  assert.equal(deadlineChecks.length, 0)

  await advance(MINUTE_MS)
  assert.deepEqual(deadlineChecks, [at(2027, 6, 9, 10, 0)])
})

test('the shared calendar is brought up to date at startup, then every 5 minutes', async () => {
  startAt(at(2027, 6, 9, 9, 58))
  const { start, syncs } = build()
  start()
  await advance(0)
  assert.deepEqual(syncs, [at(2027, 6, 9, 9, 58)])

  await advance(2 * MINUTE_MS)
  assert.deepEqual(syncs.slice(1), [at(2027, 6, 9, 10, 0)])
})
