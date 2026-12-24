import { ORPCError } from '@orpc/client'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { expect, test } from 'vitest'
import { ADMIN, BOT_SETTINGS, TRAINER, TRAINER_SETTINGS, type TrainerSettings } from './fixtures'
import { clientWith, pick, pickDay, renderAt } from './render'

const ADD_TRAINING = 'Add a weekly training'
const TRAININGS_OPEN = '/settings?section=trainings'
const SEASON_OPEN = '/settings?section=season'
const TRAININGS_SWITCH = 'Post trainings in the team chat'
const QUIZ = 'Rules quiz'
const ANSWER = /give the answer/i
const REMIND = /remind the team/i
const BREAK = /no trainings between two dates/i

/** A trainer on `path`, and what they saved. */
const asTrainer = (path: string) => {
  const calls: TrainerSettings[] = []
  renderAt(clientWith(async () => TRAINER, { updateTrainerSettings: async (input: TrainerSettings) => { calls.push(input); return input } }), path)
  return calls
}
const section = (name: string) => within(screen.getByRole('region', { name }))
const save = async (form = 0) => {
  fireEvent.click(screen.getAllByRole('button', { name: 'Save' })[form])
  expect(await screen.findByRole('status')).toBeInTheDocument()
}

test('each section says what the bot does now, and opens on its settings one at a time', async () => {
  asTrainer('/settings')

  const trainings = await screen.findByRole('link', { name: /trainings.*3 h before.*1 h before/i })
  expect(section(QUIZ).getByRole('link')).toHaveTextContent(/outdoor rules, the day before/i)
  expect(screen.queryByLabelText(REMIND)).not.toBeInTheDocument()

  fireEvent.click(trainings)
  expect(await screen.findByLabelText(REMIND)).toBeInTheDocument()
  fireEvent.click(section(QUIZ).getByRole('link'))
  expect(await screen.findByLabelText(ANSWER)).toBeInTheDocument()
  expect(screen.queryByLabelText(REMIND)).not.toBeInTheDocument()
})

test('a main switch off hides the settings of its section, and touches no other', async () => {
  const calls = asTrainer(TRAININGS_OPEN)

  fireEvent.click(await screen.findByRole('switch', { name: TRAININGS_SWITCH }))
  expect(screen.queryByLabelText(REMIND)).not.toBeInTheDocument()
  expect(section('Trainings').getByText(/^off/i)).toBeInTheDocument()
  await save()

  expect(calls).toEqual([{ ...TRAINER_SETTINGS, attendance: { ...TRAINER_SETTINGS.attendance, postsEnabled: false } }])
})

test('an invalid setting is refused in the form, before any call, and its section stays open until it is fixed', async () => {
  const calls = asTrainer(TRAININGS_OPEN)

  fireEvent.change(await screen.findByLabelText(/^alert/i, { selector: '[type=number]' }), { target: { value: '5' } })
  expect(await screen.findByRole('alert')).toBeInTheDocument()
  fireEvent.click(section(QUIZ).getByRole('link'))

  expect(await screen.findByLabelText(ANSWER)).toBeInTheDocument()
  expect(screen.getByRole('alert')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
  expect(calls).toHaveLength(0)
})

test('without the reminder, the alert may be as early as wanted', async () => {
  const calls = asTrainer(TRAININGS_OPEN)

  fireEvent.click(await screen.findByLabelText(REMIND))
  expect(screen.queryByLabelText(/^reminder/i)).not.toBeInTheDocument()
  fireEvent.change(screen.getByLabelText(/^alert/i, { selector: '[type=number]' }), { target: { value: '5' } })
  await save()

  expect(calls.map(({ attendance }) => [attendance.reminderEnabled, attendance.cancelHoursBefore])).toEqual([[false, 5]])
})

test('the quiz rules are picked apart from the season', async () => {
  const calls = asTrainer('/settings?section=quiz')

  fireEvent.click(await screen.findByLabelText('Indoor'))
  await save()

  expect(calls.map(({ rulesQuiz }) => rulesQuiz.mode)).toEqual(['indoor'])
})

test('a break needs both its days, and is gone once unticked', async () => {
  const calls = asTrainer(SEASON_OPEN)

  fireEvent.click(await screen.findByLabelText(BREAK))
  await waitFor(() => { expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled() })
  await pickDay(screen.getByRole('combobox', { name: /first day without/i }), '2027-01-02')
  await waitFor(() => { expect(screen.queryByRole('dialog')).not.toBeInTheDocument() })
  await pickDay(screen.getByRole('combobox', { name: /last day without/i }), '2027-01-09')
  await save()
  fireEvent.click(screen.getByLabelText(BREAK))
  await waitFor(() => { expect(screen.queryByRole('status')).not.toBeInTheDocument() })
  await save()

  expect(calls.map(({ trainingBreak }) => trainingBreak)).toEqual([{ from: '2027-01-02', to: '2027-01-09' }, undefined])
})

test('a season start is picked by month and day, without a year nor a 29 February', async () => {
  const calls = asTrainer(SEASON_OPEN)

  const start = await screen.findByRole('combobox', { name: /starts every year/i })
  expect(start).toHaveTextContent('1 October')
  fireEvent.click(start)
  const calendar = within(await screen.findByRole('dialog'))
  expect(calendar.queryByText('2025')).not.toBeInTheDocument()
  for (let month = 10; month > 2; month--) fireEvent.click(calendar.getByRole('button', { name: /previous month/i }))
  expect(calendar.queryByRole('button', { name: '29 February' })).not.toBeInTheDocument()
  fireEvent.click(calendar.getByRole('button', { name: '28 February' }))

  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  await save()
  expect(calls.map(({ seasons }) => seasons.winter.startDate)).toEqual([{ month: 2, day: 28 }])
})

test('a blank number is refused in plain words, and named from the other season as it keeps Save off', async () => {
  asTrainer(SEASON_OPEN)

  fireEvent.change(await screen.findByLabelText(/players needed/i), { target: { value: '' } })
  expect(await screen.findByRole('alert')).toHaveTextContent('must be a number')
  fireEvent.click(screen.getByRole('link', { name: 'Summer' }))

  await waitFor(() => { expect(screen.getByRole('alert')).toHaveTextContent('Winter') })
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
})

test('only an admin sees the technical settings, saved apart from the trainers\' ones', async () => {
  const calls: unknown[] = []
  const { unmount } = renderAt(clientWith(async () => TRAINER, { botSettings: async () => { throw new Error('not for a trainer') } }), '/settings')
  await screen.findByRole('switch', { name: TRAININGS_SWITCH })
  expect(screen.queryByRole('switch', { name: /let AI write/i })).not.toBeInTheDocument()
  unmount()

  renderAt(clientWith(async () => ADMIN, { updateBotSettings: async (input: unknown) => { calls.push(input); return input } }), '/settings')
  fireEvent.click(await screen.findByRole('switch', { name: /let AI write/i }))
  await save(1)

  expect(calls).toEqual([{ ...BOT_SETTINGS, llmEnabled: true }])
})

test('an admin sets how long training rows are kept', async () => {
  const calls: unknown[] = []
  renderAt(clientWith(async () => ADMIN, { updateBotSettings: async (input: unknown) => { calls.push(input); return input } }), '/settings?section=data')
  fireEvent.change(await screen.findByLabelText(/keep them/i), { target: { value: '30' } })
  fireEvent.click(screen.getByLabelText(/delete old training posts/i))
  await save(1)

  expect(calls).toEqual([{ ...BOT_SETTINGS, purge: { enabled: true, retentionDays: 30 } }])
})

test('an admin sets the shared calendar\'s public link, https only', async () => {
  const calls: unknown[] = []
  renderAt(clientWith(async () => ADMIN, { updateBotSettings: async (input: unknown) => { calls.push(input); return input } }), '/settings?section=calendar')
  const link = await screen.findByLabelText(/public link/i)
  const address = 'cloud.example/p/abc'
  fireEvent.change(link, { target: { value: `http://${address}` } })
  expect(await screen.findByRole('alert')).toBeInTheDocument()

  fireEvent.change(link, { target: { value: `https://${address}` } })
  await save(1)

  expect(calls).toEqual([{ ...BOT_SETTINGS, sharedCalendarLink: `https://${address}` }])
})

test('after a save, of either half, the settings are read again', async () => {
  const reads = { trainer: 0, bot: 0 }
  renderAt(clientWith(async () => ADMIN, {
    trainerSettings: async () => { reads.trainer++; return TRAINER_SETTINGS },
    botSettings: async () => { reads.bot++; return BOT_SETTINGS }
  }), '/settings')
  await screen.findByRole('switch', { name: TRAININGS_SWITCH })
  await save()
  expect(reads).toEqual({ trainer: 2, bot: 2 })
})

test('a weekly training is on one of the seven weekdays, Sunday being day 0, and can be added or removed', async () => {
  const calls = asTrainer(SEASON_OPEN)

  const [day] = await screen.findAllByRole('combobox', { name: 'Day' }) as [HTMLElement]
  expect(day).toHaveTextContent('Wednesday')
  fireEvent.click(day)
  expect((await screen.findAllByRole('option')).map(({ textContent }) => textContent)).toEqual(['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'])
  fireEvent.click(screen.getByRole('option', { name: 'Friday' }))
  await pick(screen.getByRole('combobox', { name: 'Start time' }), '20:15')
  fireEvent.click(screen.getByRole('button', { name: ADD_TRAINING }))
  await save()

  expect(calls.map(({ seasons }) => seasons.winter.practices)).toEqual([[{ day: 5, time: { hour: 20, minute: 15 } }, { day: 0, time: { hour: 19, minute: 0 } }]])
  fireEvent.click(screen.getAllByRole('button', { name: 'Remove' })[0] as HTMLElement)
  expect(screen.getAllByRole('combobox', { name: 'Day' })).toHaveLength(1)
})

test('a map link left blank is saved as none', async () => {
  const calls = asTrainer(SEASON_OPEN)

  const link = await screen.findByLabelText(/map link \(optional\)/i)
  fireEvent.change(link, { target: { value: 'https://maps.example' } })
  fireEvent.change(link, { target: { value: '' } })
  await save()

  expect(calls.map(({ seasons }) => seasons.winter.location.url)).toEqual([undefined])
})

test('a save the server refuses names each field it refuses', async () => {
  const issues = [{ path: ['attendance', 'reminderHoursBefore'], message: 'must be more than 0' }, { path: ['seasons', 'winter', 'minAttendance'], message: 'must be at least 1' }]
  renderAt(clientWith(async () => TRAINER, { updateTrainerSettings: async () => { throw new ORPCError('BAD_REQUEST', { data: { issues } }) } }), '/settings')

  fireEvent.click(await screen.findByRole('button', { name: 'Save' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('attendance.reminderHoursBefore: must be more than 0; seasons.winter.minAttendance: must be at least 1')
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
})

test('a save refused without details shows its message', async () => {
  renderAt(clientWith(async () => TRAINER, { updateTrainerSettings: async () => { throw new ORPCError('BAD_REQUEST', { message: 'Nothing changed: the quiz has no chat' }) } }), '/settings')

  fireEvent.click(await screen.findByRole('button', { name: 'Save' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('Nothing changed: the quiz has no chat')
})

test('two weekly trainings on the same day are refused, and the rows stay those that would be saved', async () => {
  asTrainer(SEASON_OPEN)
  const days = () => screen.getAllByRole('combobox', { name: 'Day' }).map(({ textContent }) => textContent)
  const choose = async (row: number, day: string) => { await pick(screen.getAllByRole('combobox', { name: 'Day' })[row] as HTMLElement, day) }

  fireEvent.click(await screen.findByRole('button', { name: ADD_TRAINING }))
  fireEvent.click(screen.getByRole('button', { name: ADD_TRAINING }))
  expect(days()).toEqual(['Wednesday', 'Sunday', 'Sunday'])
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()

  await choose(0, 'Sunday')
  await choose(0, 'Friday')
  await choose(1, 'Monday')
  expect(days()).toEqual(['Friday', 'Monday', 'Sunday'])
  expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()

  fireEvent.click(screen.getAllByRole('button', { name: 'Remove' })[1] as HTMLElement)
  expect(days()).toEqual(['Friday', 'Sunday'])
})

test('a change after a save is not shown as saved', async () => {
  asTrainer('/settings')

  await screen.findByRole('button', { name: 'Save' })
  await save()
  fireEvent.click(screen.getByRole('switch', { name: TRAININGS_SWITCH }))

  await waitFor(() => { expect(screen.queryByRole('status')).not.toBeInTheDocument() })
})
