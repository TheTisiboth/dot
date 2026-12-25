import '#test/helpers/testEnv'
import { test, after, beforeEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { type AddressInfo } from 'node:net'
import { Ollama } from 'ollama'
import { MARKERS } from '#training/domain/markers'
import { EMOJIS } from '#shared/emojis'
import { parseLocation } from '#config/env'
import { formatClock } from '#shared/formatters'
import { LLM_TIMEOUT_MS, llmWriter } from '#adapters/ollama/llmWriter'
import { trainingMessages } from '#training/application/messages'
import * as prompts from '#training/domain/prompts'
import * as templates from '#training/domain/templates'
import { at } from '#test/fixtures/dates'
import { calendarOf, testConfig } from '#test/fixtures/config'

// Fake Ollama over HTTP, the real client's boundary
let reply: { status: number; content: string }
const ollama = createServer((_req, res) => {
  res.writeHead(reply.status, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify({ message: { role: 'assistant', content: reply.content }, done: true }))
})
await new Promise<void>(resolve => ollama.listen(0, '127.0.0.1', resolve))
after(() => { ollama.close() })

const config = testConfig()
const generator = trainingMessages(llmWriter(config.ollama, new Ollama({ host: `http://127.0.0.1:${(ollama.address() as AddressInfo).port}` }), () => true))
// Tue 2027-01-05 20:30, a winter practice
const DAY_BEFORE = at(2027, 1, 4)
const training = calendarOf(config).nextTraining(DAY_BEFORE)
const attendance = { count: 3, threshold: 8 }

beforeEach(() => { reply = { status: 200, content: 'Come play!\n\nSo far 3 of 8, react 👍.' } })

test('the announcement asks for a 👍 and names location and time', () => {
  const message = templates.announcement(training, DAY_BEFORE)

  assert.ok(message.includes(EMOJIS.THUMBS_UP))
  assert.ok(message.includes(training.location.name))
  assert.ok(message.includes(formatClock(training.startsAt)))
})

test('the announcement names the throwing time when there is one', () => {
  const message = templates.announcement({ ...training, startsAt: at(2027, 1, 5, 20, 30), throwingAt: at(2027, 1, 5, 20, 0) }, DAY_BEFORE)

  assert.ok(message.includes('20:00'))
  assert.ok(message.includes('20:30'))
})

test('the announcement asks for 👍 or 👎, template and LLM alike', () => {
  for (const text of [templates.announcement(training, DAY_BEFORE), prompts.announcement(training, DAY_BEFORE)]) {
    assert.ok(text.includes(EMOJIS.THUMBS_UP))
    assert.ok(text.includes(EMOJIS.THUMBS_DOWN))
  }
})

test('the prompts name no clock time but the training\'s own', () => {
  const own = formatClock(training.startsAt)
  const allPrompts = [prompts.announcement(training, DAY_BEFORE), prompts.trainerRequest(training, DAY_BEFORE), prompts.attendanceReminder(training, attendance)]

  for (const prompt of allPrompts) {
    for (const [time] of prompt.matchAll(/\d{1,2}:\d{2}/g)) assert.equal(time, own)
  }
})

test('each message names the training\'s day as of when it is sent: tomorrow the day before, its date any earlier', () => {
  const textsOn = (now: Date) => [templates.announcement, templates.trainerRequest, templates.keyRequest, prompts.announcement, prompts.trainerRequest].map(write => write(training, now))

  for (const text of textsOn(DAY_BEFORE)) assert.match(text, /tomorrow/i)
  for (const text of textsOn(at(2027, 1, 5, 9))) {
    assert.match(text, /today/i)
    assert.doesNotMatch(text, /tomorrow/i)
  }
  for (const text of textsOn(at(2027, 1, 2))) {
    assert.ok(text.includes('Tuesday, Jan 5'))
    assert.doesNotMatch(text, /tomorrow|today/i)
  }
})

test('the trainer request asks for a 👍', () => {
  const message = templates.trainerRequest(training, DAY_BEFORE)
  assert.ok(message.includes(EMOJIS.THUMBS_UP))
})

test('the key request carries its marker, and asks for 👍 or 😢', () => {
  const message = templates.keyRequest(training, DAY_BEFORE)

  assert.ok(message.startsWith(MARKERS.KEY))
  assert.ok(message.includes(EMOJIS.CRYING))
  assert.ok(message.includes(EMOJIS.THUMBS_UP))
})

test('the cancellation carries the marker, count and threshold', () => {
  const message = templates.cancellationNotice(training, attendance, config.team.attendance.cancelHoursBefore)

  assert.ok(message.startsWith(MARKERS.CANCELLATION))
  assert.ok(message.includes(`<b>${attendance.count}</b>`))
  assert.ok(message.includes(`<b>${attendance.threshold}</b>`))
})

test('the template reminder carries the marker, count and threshold', () => {
  const message = templates.attendanceReminder(training, attendance)

  assert.ok(message.startsWith(MARKERS.ATTENDANCE_REMINDER))
  assert.ok(message.includes(String(attendance.count)))
  assert.ok(message.includes(String(attendance.threshold)))
})

test('the LLM reminder gets the marker when the LLM leaves it out', async () => {
  const message = (await generator.attendanceReminder(training, attendance)).html

  assert.ok(message.startsWith(MARKERS.ATTENDANCE_REMINDER))
  assert.ok(message.includes('Come play!'))
})

test('the LLM reminder keeps a single marker when the LLM already wrote it', async () => {
  reply.content = `${MARKERS.ATTENDANCE_REMINDER} Come play!`
  const message = (await generator.attendanceReminder(training, attendance)).html

  assert.ok(message.startsWith(MARKERS.ATTENDANCE_REMINDER))
  assert.equal(message.split(MARKERS.ATTENDANCE_REMINDER).length, 2)
})

test('a failing LLM falls back to the templates', async () => {
  reply = { status: 500, content: '' }

  const reminder = (await generator.attendanceReminder(training, attendance)).html
  const announcement = (await generator.announcement(training, DAY_BEFORE)).html

  assert.ok(reminder.startsWith(MARKERS.ATTENDANCE_REMINDER))
  assert.ok(reminder.includes(String(attendance.threshold)))
  assert.ok(announcement.includes(EMOJIS.THUMBS_UP))
})

test('an empty LLM reply falls back to the template', async () => {
  reply.content = '  '
  const message = (await generator.trainerRequest(training, DAY_BEFORE)).html
  assert.ok(message.includes(EMOJIS.THUMBS_UP))
})

test('an LLM reply comes out one line per paragraph, one empty line between them', async () => {
  reply.content = '\n  Come play!  \n\n\n   React 👍.\nSee you there\n\n'
  const message = (await generator.trainerRequest(training, DAY_BEFORE)).html
  assert.equal(message, 'Come play!\n\nReact 👍.\n\nSee you there')
})

test('the prompts carry the facts the LLM must state', () => {
  const time = formatClock(training.startsAt)

  for (const prompt of [prompts.announcement(training, DAY_BEFORE), prompts.trainerRequest(training, DAY_BEFORE)]) {
    assert.ok(prompt.includes(time))
    assert.ok(prompt.includes(training.season))
  }
  assert.ok(prompts.announcement(training, DAY_BEFORE).includes(training.location.name))

  const reminder = prompts.attendanceReminder(training, attendance)
  assert.ok(reminder.includes(time))
  assert.ok(reminder.includes(String(attendance.count)))
  assert.ok(reminder.includes(String(attendance.threshold)))
})

test('an LLM-less writer always falls back to the template', async () => {
  const templateOnly = trainingMessages(llmWriter(config.ollama, null, () => true))

  assert.equal((await templateOnly.announcement(training, DAY_BEFORE)).html, templates.announcement(training, DAY_BEFORE))
  assert.equal((await templateOnly.trainerRequest(training, DAY_BEFORE)).html, templates.trainerRequest(training, DAY_BEFORE))
  assert.equal((await templateOnly.attendanceReminder(training, attendance)).html, templates.attendanceReminder(training, attendance))
})

test('a training with a title gets the templates, which name it, while the LLM is on', async () => {
  const testspiel = { ...training, title: 'Testspiel <vs Berlin>' }

  const announcement = await generator.announcement(testspiel, DAY_BEFORE)
  const reminder = await generator.attendanceReminder(testspiel, attendance)

  assert.equal(announcement.html, templates.announcement(testspiel, DAY_BEFORE))
  assert.equal(reminder.html, templates.attendanceReminder(testspiel, attendance))
  for (const html of [announcement.html, reminder.html]) assert.ok(html.includes('Testspiel &lt;vs Berlin&gt;'))
  assert.ok(templates.cancellationNotice(testspiel, attendance, 1).includes('Testspiel &lt;vs Berlin&gt;'))
})

test('each LLM message carries its template, for when Telegram cannot parse the LLM text', async () => {
  assert.equal((await generator.announcement(training, DAY_BEFORE)).template, templates.announcement(training, DAY_BEFORE))
  assert.equal((await generator.trainerRequest(training, DAY_BEFORE)).template, templates.trainerRequest(training, DAY_BEFORE))
  assert.equal((await generator.attendanceReminder(training, attendance)).template, templates.attendanceReminder(training, attendance))
})

test('a hanging LLM falls back to the template once the timeout passes', async () => {
  mock.timers.enable({ apis: ['setTimeout'] })
  try {
    const never = () => new Promise<never>(() => {})
    const hanging = trainingMessages(llmWriter(config.ollama, { chat: never, list: never }, () => true))

    const message = hanging.announcement(training, DAY_BEFORE)
    mock.timers.tick(LLM_TIMEOUT_MS)

    assert.equal((await message).html, templates.announcement(training, DAY_BEFORE))
  } finally {
    mock.timers.reset()
  }
})

const stPauli = { ...training, location: parseLocation('[St. Pauli (Halle 2)](https://maps.example/st-pauli?a=1&b=2)') }
const stPauliLink = '<a href="https://maps.example/st-pauli?a=1&amp;b=2">St. Pauli (Halle 2)</a>'

test('a location link with pattern characters is linked in the template announcement', () => {
  const message = templates.announcement(stPauli, DAY_BEFORE)
  assert.ok(message.includes(stPauliLink))
})

test('a location link with pattern characters is linked in the LLM announcement', async () => {
  reply.content = 'Training at St. Pauli (Halle 2) tomorrow, react 👍'
  const message = (await generator.announcement(stPauli, DAY_BEFORE)).html
  assert.ok(message.includes(stPauliLink))
})

test('LLM text with markup characters reaches the announcement escaped and intact', async () => {
  reply.content = 'Sky_plastic time * <3 & [go'
  const message = (await generator.announcement(training, DAY_BEFORE)).html
  assert.ok(message.includes('Sky_plastic time * &lt;3 &amp; [go'))
})

test('a location without a link is the plain name', () => {
  assert.deepEqual(parseLocation('Hall'), { name: 'Hall' })
})
