import '#test/helpers/testEnv'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formatDateShort, formatIsoDay, formatTime } from '#shared/formatters'
import { trainingCalendar } from '#training/domain/calendar'
import { SEASON_DATES, SUMMER_TRAINING, at } from '#test/fixtures/dates'
import { HOUR_MS } from '#test/helpers/clock'
import { calendarOf, movedTo, practices, testConfig } from '#test/fixtures/config'

const config = testConfig()
const seasons = calendarOf(config)

test('the season switches exactly on each start date', () => {
  assert.equal(seasons.seasonOn(SEASON_DATES.lastWinterDay), 'winter')
  assert.equal(seasons.seasonOn(SEASON_DATES.summerStart), 'summer')
  assert.equal(seasons.seasonOn(SEASON_DATES.lastSummerDay), 'summer')
  assert.equal(seasons.seasonOn(SEASON_DATES.winterStart), 'winter')
})

test('winter spans the new year', () => {
  assert.equal(seasons.seasonOn(SEASON_DATES.newYearsEve), 'winter')
  assert.equal(seasons.seasonOn(SEASON_DATES.newYearsDay), 'winter')
  assert.deepEqual(seasons.seasonConfigOn(SEASON_DATES.newYearsDay).location, config.team.seasons.winter.location)
})

test('the seasons follow their start dates when winter starts in January', () => {
  const januaryWinter = calendarOf(testConfig({}, { winter: { startDate: { month: 1, day: 10 } } }))

  assert.equal(seasons.seasonOn(at(2027, 1, 9)), 'winter')

  assert.equal(januaryWinter.seasonOn(at(2027, 1, 9)), 'summer')
  assert.equal(januaryWinter.seasonOn(at(2027, 1, 10)), 'winter')
  assert.equal(januaryWinter.seasonOn(at(2027, 5, 19)), 'winter')
  assert.equal(januaryWinter.seasonOn(at(2027, 5, 20)), 'summer')
  assert.equal(januaryWinter.seasonOn(at(2027, 12, 31)), 'summer')
})

test('the next training is the next practice of the current season', () => {
  const morning = new Date(SUMMER_TRAINING.at.getTime() - 9 * HOUR_MS)
  assert.deepEqual(seasons.nextTraining(morning).startsAt, SUMMER_TRAINING.at)
  // Strictly after: at its start time, a training is no longer the next one
  assert.deepEqual(seasons.nextTraining(SUMMER_TRAINING.at).startsAt, at(2027, 6, 13, 19, 0))
})

test('the next training crosses the new year', () => {
  assert.deepEqual(seasons.nextTraining(at(2026, 12, 31, 22)).startsAt, at(2027, 1, 2, 21, 0))
})

test('the next training across a season switch uses the new season weekdays', () => {
  // Tue 2027-05-18 after practice: winter would give Sat 22nd, but summer starts on the 20th
  const next = seasons.nextTraining(at(2027, 5, 18, 21))

  assert.deepEqual(next.startsAt, at(2027, 5, 23, 19, 0))
  assert.equal(next.season, 'summer')
  assert.deepEqual(next.location, config.team.seasons.summer.location)
})

test('a training starts only on a practice day, at its time', () => {
  assert.deepEqual(seasons.trainingStartingAt(SUMMER_TRAINING.at)?.startsAt, SUMMER_TRAINING.at)
  assert.equal(seasons.trainingStartingAt(at(2027, 6, 9, 19, 0)), undefined)
  assert.equal(seasons.trainingStartingAt(at(2027, 6, 8, 19, 30)), undefined)
  assert.equal(seasons.trainingStartingAt(at(2027, 6, 10, 19, 30)), undefined)
})

test('the training follows the season of its own day', () => {
  // Winter starts Tue 2026-09-15: a winter Tuesday, the day after a summer one
  assert.equal(seasons.trainingStartingAt(at(2026, 9, 15, 20, 30))?.season, 'winter')
  // Winter starts Wed 2027-09-15: a summer Wednesday, but winter has no Wednesday practice
  assert.equal(seasons.trainingStartingAt(at(2027, 9, 15, 19, 30)), undefined)
})

test('every practice time of both seasons gets a check', () => {
  assert.deepEqual(new Set(seasons.practiceTimes().map(formatTime)), new Set(['20:30', '21:00', '19:00', '19:30']))
})

test('an override changes its training only: start and place moved the same day, the next one regular', () => {
  const wednesday = at(2027, 6, 9, 19, 30)
  const calendar = calendarOf(config, [{ trainingAt: wednesday, cancelled: true, startsAt: at(2027, 6, 9, 18, 0), location: { name: 'Beach' } }])

  const next = calendar.nextTraining(at(2027, 6, 9, 10))
  assert.deepEqual(next.scheduledAt, wednesday)
  assert.deepEqual(next.startsAt, at(2027, 6, 9, 18, 0))
  assert.equal(next.location.name, 'Beach')
  assert.equal(next.cancelled, true)

  const after = calendar.nextTraining(wednesday)
  assert.deepEqual(after.startsAt, at(2027, 6, 13, 19, 0))
  assert.equal(after.location.name, config.team.seasons.summer.location.name)
  assert.equal(after.cancelled, false)
})

test('the next trainings follow their actual start: moved later, one is still ahead past its regular start; moved earlier, it is over before', () => {
  const wednesday = at(2027, 6, 9, 19, 30)
  const sunday = at(2027, 6, 13, 19, 0)
  const later = calendarOf(config, [movedTo({ hour: 21, minute: 0 })({ scheduledAt: wednesday })])
  const earlier = calendarOf(config, [movedTo({ hour: 17, minute: 0 })({ scheduledAt: wednesday })])
  const starts = (calendar: typeof later, now: Date) => calendar.upcoming(now, 2).map(({ scheduledAt }) => scheduledAt)

  assert.deepEqual(starts(later, at(2027, 6, 9, 20, 0)), [wednesday, sunday])
  assert.deepEqual(starts(later, at(2027, 6, 9, 21, 0)), [sunday, at(2027, 6, 16, 19, 30)])
  assert.deepEqual(starts(earlier, at(2027, 6, 9, 16, 0)), [wednesday, sunday])
  assert.deepEqual(starts(earlier, at(2027, 6, 9, 18, 0)), [sunday, at(2027, 6, 16, 19, 30)])
  assert.deepEqual(later.nextTraining(at(2027, 6, 9, 20, 0)).startsAt, at(2027, 6, 9, 21, 0))
})

test('on consecutive days, the next announcement can be that of the day after, earlier in its day', () => {
  // Wed 19:30, then Thu 18:00, announced Wed 18:00
  const calendar = calendarOf(testConfig({}, { summer: { practices: practices('3:19:30,4:18:00') } }))

  assert.deepEqual(calendar.nextAnnouncement(at(2027, 6, 9, 17)).announcesAt, at(2027, 6, 9, 18, 0))
})

test('the training of a day is found by its date, none on a day without practice', () => {
  assert.deepEqual(seasons.trainingOn(at(2027, 6, 9))?.scheduledAt, at(2027, 6, 9, 19, 30))
  assert.equal(seasons.trainingOn(at(2027, 6, 10)), undefined)
})

test('the upcoming trainings follow each other by their regular start', () => {
  assert.deepEqual(seasons.upcoming(at(2027, 6, 9, 10), 3).map(({ scheduledAt }) => scheduledAt), [at(2027, 6, 9, 19, 30), at(2027, 6, 13, 19, 0), at(2027, 6, 16, 19, 30)])
})

test('the training days of a season list each of its practice times', () => {
  const days = seasons.trainingDaysText('winter')
  for (const { time } of config.team.seasons.winter.practices) assert.ok(days.includes(formatTime(time)))
})

test('/info ends a season the day before the next season starts, in the year it next starts', () => {
  const marchSummer = calendarOf(testConfig({}, { summer: { startDate: { month: 3, day: 1 } } }))
  const feb28 = formatDateShort({ month: 2, day: 28 })
  const feb29 = formatDateShort({ month: 2, day: 29 })
  const winterEnd = (now: Date) => [feb28, feb29].filter(end => marchSummer.scheduleText(now).includes(end))

  assert.deepEqual(winterEnd(at(2026, 6, 1)), [feb28])
  assert.deepEqual(winterEnd(at(2027, 6, 1)), [feb29])
  assert.deepEqual(winterEnd(at(2028, 2, 29)), [feb29])
  assert.deepEqual(winterEnd(at(2028, 3, 1)), [feb28])

  const januaryWinter = calendarOf(testConfig({}, { winter: { startDate: { month: 1, day: 1 } } }))
  assert.ok(januaryWinter.scheduleText(at(2026, 6, 1)).includes(formatDateShort({ month: 12, day: 31 })))
})

test('the next announcement is the one still ahead, at the configured time even when the training is moved', () => {
  const moved = calendarOf(config, [at(2027, 6, 9, 19, 30), at(2027, 6, 13, 19, 0)].map(scheduledAt => movedTo({ hour: 18, minute: 0 })({ scheduledAt })))

  const ahead = moved.nextAnnouncement(at(2027, 6, 8, 10))
  assert.deepEqual(ahead.announcesAt, at(2027, 6, 8, 19, 30))
  assert.deepEqual(ahead.training.startsAt, at(2027, 6, 9, 18, 0))

  const passed = moved.nextAnnouncement(at(2027, 6, 8, 20))
  assert.deepEqual(passed.announcesAt, at(2027, 6, 12, 19, 0))
  assert.deepEqual(passed.training.startsAt, at(2027, 6, 13, 18, 0))
})

test('an extra training takes its place among the weekly ones, which stay as they are; the rest comes from its season', () => {
  const extra = { trainingAt: at(2027, 6, 11, 10, 15), location: { name: 'Beach' } }
  const calendar = calendarOf(config, [], [extra])
  const wednesday = at(2027, 6, 9, 10)
  const regular = seasons.upcoming(wednesday, 2)

  const [first, added, second] = calendar.upcoming(wednesday, 3)
  assert.deepEqual([first, second], regular)
  assert.deepEqual(added.startsAt, extra.trainingAt)
  assert.deepEqual(added.location, extra.location)
  assert.equal(added.minAttendance, regular[0].minAttendance)
  assert.equal(added.keyRequestEnabled, regular[0].keyRequestEnabled)
  assert.deepEqual(calendar.trainingOn(at(2027, 6, 11, 23))?.scheduledAt, extra.trainingAt)
  assert.deepEqual(calendar.nextAnnouncement(at(2027, 6, 9, 10)).announcesAt, at(2027, 6, 10, 10, 15))
  assert.ok(calendar.practiceTimes().map(formatTime).includes('10:15'))
})

test('a settings change applies at the next call, with no new calendar', () => {
  let team = config.team
  const calendar = trainingCalendar(() => team, () => [], () => [])
  assert.equal(calendar.nextTraining(SUMMER_TRAINING.at).location.name, config.team.seasons.summer.location.name)

  team = { ...team, seasons: { ...team.seasons, summer: { ...team.seasons.summer, location: { name: 'Moved park' } } } }
  assert.equal(calendar.nextTraining(SUMMER_TRAINING.at).location.name, 'Moved park')
})

test('a break takes away the weekly trainings of its days, both ends included, however long it is; an extra one stays', () => {
  const wednesday = at(2027, 6, 9, 10)
  const [first, second, third] = seasons.upcoming(wednesday, 3)
  const breakOver = (to: string) => testConfig({}, { trainingBreak: { from: formatIsoDay(first.scheduledAt), to } })
  const short = calendarOf(breakOver(formatIsoDay(second.scheduledAt)))

  assert.deepEqual(short.nextTraining(wednesday), third)
  assert.equal(short.trainingOn(first.scheduledAt), undefined)
  assert.equal(short.trainingStartingAt(second.scheduledAt), undefined)

  const long = calendarOf(breakOver('2027-12-31'))
  assert.ok(long.nextTraining(wednesday).startsAt >= at(2028, 1, 1))
  assert.ok(long.nextAnnouncement(wednesday).training.startsAt >= at(2028, 1, 1))

  const extra = { trainingAt: at(2027, 6, 11, 10, 15), location: { name: 'Beach' } }
  assert.deepEqual(calendarOf(breakOver('2027-12-31'), [], [extra]).nextTraining(wednesday).startsAt, extra.trainingAt)
})
