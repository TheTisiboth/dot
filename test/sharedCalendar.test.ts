import '#test/helpers/testEnv'
import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { nextcloudCalendar } from '#adapters/caldav/nextcloudCalendar'
import { auditLog } from '#adapters/db/auditLog'
import { tournamentRows } from '#adapters/db/tournaments'
import { DAY_MS, HOUR_MS } from '#shared/time'
import { calendarSync } from '#sharedCalendar/application/sync'
import { type CalendarEvent, toIcs } from '#sharedCalendar/domain/event'
import { tournaments } from '#tournament/application/tournaments'
import { trainingEvents } from '#training/application/status'
import { type ExtraTraining } from '#training/domain/extraTraining'
import { type TrainingOverride } from '#training/domain/overrides'
import { fakeNextcloud } from '#test/fakes/nextcloud'
import { calendarOf, cancelled, movedTo, practices, testConfig } from '#test/fixtures/config'
import { SEASON_DATES, SUMMER_TRAINING, at, beforeTraining } from '#test/fixtures/dates'
import { migratedDatabase } from '#test/helpers/database'

const TRAINING = 'dot-training-2027-06-09.ics'
const CUP = 'dot-tournament-1.ics'
const BY_HAND = 'picnic.ics'
const PICNIC: CalendarEvent = { id: '', category: 'Tournament', title: 'Picnic', when: { firstDay: '2027-08-01', lastDay: '2027-08-01' }, location: 'Park', description: '', cancelled: false }
const USER = { telegramId: '11', name: 'Robin' }
const utc = (date: Date) => date.toISOString().replace(/[-:]|\.\d+/g, '')

/** The sync of `config`'s trainings and of tournaments into a calendar that also holds someone's own event. */
const build = async (t: TestContext) => {
  const nextcloud = await fakeNextcloud()
  t.after(nextcloud.close)
  nextcloud.files.set(BY_HAND, toIcs(PICNIC, at(2027, 1, 1)).replace('UID:dot-', 'UID:picnic'))
  const database = await migratedDatabase()
  await database.panelMember.create({ data: { telegramId: USER.telegramId, name: USER.name } })
  const cups = tournaments({ store: tournamentRows(database), record: auditLog(database), chat: undefined, settings: () => testConfig().team.tournaments, report: async () => {}, panelUrl: new URL('https://panel.example') })
  const reports: string[] = []
  const schedule: { config: ReturnType<typeof testConfig>; overrides: TrainingOverride[]; extras: ExtraTraining[] } = { config: testConfig(), overrides: [], extras: [] }
  const sync = calendarSync({
    calendar: nextcloudCalendar({ url: nextcloud.url, user: 'dot', password: 'app-password' }),
    events: async now => [...trainingEvents(calendarOf(schedule.config, schedule.overrides, schedule.extras))(now), ...await cups.events()],
    report: async text => { reports.push(text) }
  })
  return { nextcloud, cups, schedule, sync, reports }
}

const DETAILS = {
  name: 'Cup; the 1st, "big"', startDate: '2027-07-03', endDate: '2027-07-04', location: 'Berlin', locationUrl: null, division: 'open' as const, format: null, surface: null, level: null,
  teamFee: 1400, playerFee: 17.25, applyBy: '2027-06-20', website: null, telegramGroup: 'https://t.me/secret', timePlan: null, applicantIds: [1], notes: 'Robin is injured'
}

test('the trainings of the next weeks are written in UTC with their place, and a second run writes nothing', async t => {
  const { nextcloud, sync } = await build(t)
  const now = beforeTraining(DAY_MS)

  await sync(now)

  assert.ok(nextcloud.written().length > 8)
  const event = nextcloud.event(TRAINING)
  assert.equal(event.DTSTART, utc(SUMMER_TRAINING.at))
  assert.ok(event.DTEND > event.DTSTART)
  assert.equal(event.LOCATION, 'Park')
  assert.deepEqual(nextcloud.credentials, new Set([`Basic ${Buffer.from('dot:app-password').toString('base64')}`]))

  await sync(new Date(now.getTime() + HOUR_MS))
  assert.deepEqual(nextcloud.written(), [])
})

test('trainings and tournaments are told apart by their category', async t => {
  const { nextcloud, cups, sync } = await build(t)
  const now = beforeTraining(DAY_MS)
  await cups.add(DETAILS, false, USER, now)

  await sync(now)

  assert.deepEqual([nextcloud.event(TRAINING).CATEGORIES, nextcloud.event(CUP).CATEGORIES], ['Training', 'Tournament'])
})

test('a training moved, cancelled then put back changes its one event, and no other', async t => {
  const { nextcloud, schedule, sync } = await build(t)
  const now = beforeTraining(DAY_MS)
  const training = { scheduledAt: SUMMER_TRAINING.at }
  await sync(now)
  nextcloud.written()

  schedule.overrides = [movedTo({ hour: 18, minute: 0 }, 'Beach')(training)]
  await sync(now)
  assert.deepEqual(nextcloud.written(), [`PUT ${TRAINING}`])
  assert.deepEqual([nextcloud.event(TRAINING).DTSTART, nextcloud.event(TRAINING).LOCATION], [utc(at(2027, 6, 9, 18, 0)), 'Beach'])

  schedule.overrides = [cancelled(training)]
  await sync(now)
  assert.deepEqual(nextcloud.written(), [`PUT ${TRAINING}`])
  assert.equal(nextcloud.event(TRAINING).STATUS, 'CANCELLED')

  schedule.overrides = []
  await sync(now)
  assert.deepEqual(nextcloud.written(), [`PUT ${TRAINING}`])
  assert.notEqual(nextcloud.event(TRAINING).STATUS, 'CANCELLED')
})

test('a training tells when throwing starts and where it is on the map, unless it is cancelled: then only why, if told', async t => {
  const { nextcloud, schedule, sync } = await build(t)
  const now = beforeTraining(DAY_MS)
  schedule.config = testConfig({}, { summer: { location: { name: 'Park', url: 'https://maps.example/park' }, throwingMinutesBefore: 30 } })
  const training = { scheduledAt: SUMMER_TRAINING.at }

  schedule.overrides = [movedTo({ hour: 18, minute: 0 })(training)]
  await sync(now)
  assert.equal(nextcloud.event(TRAINING).LOCATION, 'Park')
  assert.match(nextcloud.event(TRAINING).DESCRIPTION, /17:30.*https:\/\/maps\.example\/park/)

  schedule.overrides = [cancelled(training)]
  await sync(now)
  assert.equal(nextcloud.event(TRAINING).DESCRIPTION, '')

  schedule.overrides = [{ ...cancelled(training), cancelReason: 'Test game' }]
  await sync(now)
  assert.equal(nextcloud.event(TRAINING).DESCRIPTION, 'Test game')
})

test('a training with a title is its event\'s title, cancelled or not', async t => {
  const { nextcloud, schedule, sync } = await build(t)
  const now = beforeTraining(DAY_MS)
  const training = { scheduledAt: SUMMER_TRAINING.at }

  schedule.overrides = [{ trainingAt: training.scheduledAt, cancelled: false, title: 'Testspiel' }]
  await sync(now)
  assert.equal(nextcloud.event(TRAINING).SUMMARY, 'Testspiel')
  assert.notEqual(nextcloud.event(TRAINING).STATUS, 'CANCELLED')

  schedule.overrides = [{ ...cancelled(training), title: 'Testspiel' }]
  await sync(now)
  assert.match(nextcloud.event(TRAINING).SUMMARY, /Testspiel/)
  assert.equal(nextcloud.event(TRAINING).STATUS, 'CANCELLED')
})

test('an extra training is added, however far ahead', async t => {
  const { nextcloud, schedule, sync } = await build(t)
  const now = beforeTraining(DAY_MS)
  await sync(now)
  nextcloud.written()

  schedule.extras = [{ trainingAt: at(2027, 10, 29, 18, 0), location: { name: 'Lake' } }]
  await sync(now)

  assert.deepEqual(nextcloud.written(), ['PUT dot-training-2027-10-29.ics'])
})

test('new practice days in the settings replace the trainings ahead; the one under way and the past ones stay', async t => {
  const { nextcloud, schedule, sync } = await build(t)
  await sync(beforeTraining(8 * DAY_MS))
  nextcloud.written()

  // Wednesday's training started an hour ago, and Sunday's 2027-06-06 is over
  const during = new Date(SUMMER_TRAINING.at.getTime() + HOUR_MS)
  schedule.config = testConfig({}, { summer: { practices: practices('3:19:30,5:18:00') } })
  await sync(during)

  const written = nextcloud.written()
  assert.ok(written.includes('DELETE dot-training-2027-06-13.ics'))
  assert.ok(written.includes('PUT dot-training-2027-06-11.ics'))
  assert.ok(nextcloud.files.has(TRAINING))
  assert.ok(nextcloud.files.has('dot-training-2027-06-06.ics'))
})

test('across a season switch, each training has its own season\'s day and place', async t => {
  const { nextcloud, sync } = await build(t)

  await sync(new Date(SEASON_DATES.lastSummerDay.getTime() - 7 * DAY_MS))

  assert.equal(nextcloud.event('dot-training-2027-09-12.ics').LOCATION, 'Park')
  assert.equal(nextcloud.event('dot-training-2027-09-18.ics').LOCATION, 'Hall')
})

test('a tournament is there on all its days from when it is added, follows its edits, and goes once refused or deleted', async t => {
  const { nextcloud, cups, sync } = await build(t)
  const now = beforeTraining(DAY_MS)
  await cups.add(DETAILS, false, USER, now)
  await sync(now)
  // The end of whole days is the day after
  assert.deepEqual([nextcloud.event(CUP).DTSTART, nextcloud.event(CUP).DTEND], ['20270703', '20270705'])

  await cups.update(1, 1, { ...DETAILS, location: 'Leipzig' }, undefined, USER, now)
  await sync(now)
  assert.equal(nextcloud.event(CUP).LOCATION, 'Leipzig')

  await cups.setStatus(1, 'notAccepted', USER, now)
  await sync(now)
  assert.equal(nextcloud.files.has(CUP), false)

  await cups.setStatus(1, 'confirmed', USER, now)
  await sync(now)
  assert.ok(nextcloud.files.has(CUP))

  await cups.remove(1, USER, now)
  await sync(now)
  assert.equal(nextcloud.files.has(CUP), false)
})

test('a tournament tells how it is played and its links, only those that are known', async t => {
  const { nextcloud, cups, sync } = await build(t)
  const now = beforeTraining(DAY_MS)
  const links = { locationUrl: 'https://maps.example/berlin', website: 'https://cup.example', timePlan: 'https://cup.example/games' }
  await cups.add({ ...DETAILS, ...links, format: 'fives', surface: 'grass', level: 'high' }, false, USER, now)
  await cups.add(DETAILS, false, USER, now)
  await sync(now)

  const linesOf = (file: string) => nextcloud.event(file).DESCRIPTION.split('\\n')
  const [played, ...rest] = linesOf(CUP)
  for (const part of [/open/i, /5v5/, /grass/i, /high/i]) assert.match(played, part)
  assert.deepEqual(rest.map(line => line.slice(line.indexOf('https://'))), [...Object.values(links), 'https://panel.example/tournaments/1'])
  assert.equal(linesOf('dot-tournament-2.ics').length, 2)
})

test('a past tournament stays in the calendar and is not written again', async t => {
  const { nextcloud, cups, sync } = await build(t)
  await cups.add(DETAILS, false, USER, at(2027, 7, 1))
  await sync(at(2027, 7, 1))
  nextcloud.written()

  for (const now of [at(2027, 7, 5, 0, 30), at(2027, 7, 20)]) await sync(now)

  assert.deepEqual(nextcloud.written().filter(write => write.endsWith(CUP)), [])
  assert.ok(nextcloud.files.has(CUP))
})

test('a tournament\'s event tells anyone its name and link, but no person, status, fee, deadline, note or group', async t => {
  const { nextcloud, cups, sync } = await build(t)
  await cups.add(DETAILS, false, USER, at(2027, 6, 1))
  await sync(at(2027, 6, 1))

  const ics = nextcloud.files.get(CUP) ?? ''
  assert.equal(nextcloud.event(CUP).SUMMARY, 'Cup\\; the 1st\\, "big"')
  assert.match(ics, /https:\/\/panel\.example\/tournaments\/1/)
  assert.doesNotMatch(ics, /Robin|injured|€|1400|17\.25|t\.me|06-20|Jun 20|applied/i)
})

test('an event someone added by hand is never written nor removed', async t => {
  const { nextcloud, schedule, sync } = await build(t)
  const before = nextcloud.files.get(BY_HAND)

  await sync(beforeTraining(DAY_MS))
  schedule.config = testConfig({}, { summer: { practices: practices('1:18:00') } })
  await sync(beforeTraining(DAY_MS))

  assert.equal(nextcloud.files.get(BY_HAND), before)
  assert.equal(nextcloud.written().some(write => write.endsWith(BY_HAND)), false)
})

test('a failing calendar never throws, is reported once when it lasts, and is caught up after', async t => {
  t.mock.method(console, 'error', () => {})
  const { nextcloud, sync, reports } = await build(t)
  const now = beforeTraining(DAY_MS)

  nextcloud.answerWith(401)
  await sync(now)
  assert.deepEqual(reports, [])
  for (let run = 0; run < 5; run++) await sync(now)
  assert.equal(reports.length, 1)

  nextcloud.answerWith(200)
  await sync(now)
  assert.ok(nextcloud.files.has(TRAINING))
})

test('text from the panel cannot add a line of its own to an event', () => {
  const ics = toIcs({ ...PICNIC, location: 'Park\r\nATTENDEE:mailto:x@example.com', description: 'a\\b\nc' }, at(2027, 1, 1))

  assert.ok(ics.split('\r\n').every(line => !line.startsWith('ATTENDEE') && !line.includes('\n')))
  assert.ok(ics.includes('DESCRIPTION:a\\\\b\\nc\r\n'))
})

test('removing an event that is already gone is fine', async t => {
  const { nextcloud } = await build(t)

  await nextcloudCalendar({ url: nextcloud.url, user: 'dot', password: 'x' }).remove('dot-gone')

  assert.deepEqual(nextcloud.written(), ['DELETE dot-gone.ics'])
})
