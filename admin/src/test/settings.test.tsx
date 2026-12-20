import { ORPCError } from '@orpc/client'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { expect, test } from 'vitest'
import { ADMIN, BOT_SETTINGS, BOT_TAB, TRAINER, TRAINING_SETTINGS, type TrainingSettings } from './fixtures'
import { clientWith, pick, renderAt } from './render'

const ADD_TRAINING = 'Add a weekly training'
const WINTER_TAB = 'Winter season'
const BOT_PAGE = '/settings?tab=bot'

test('an invalid setting is refused in the form, with the schema message, before any call', async () => {
  const calls: unknown[] = []
  renderAt(clientWith(async () => TRAINER, { updateTrainingSettings: async (input: unknown) => { calls.push(input); return input } }), '/settings')

  fireEvent.change(await screen.findByLabelText(/alert the trainers/i), { target: { value: '5' } })

  expect(await screen.findByRole('alert')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
  expect(calls).toHaveLength(0)
})

test('a valid save sends the training settings with the change, and nothing of the bot\'s', async () => {
  const calls: unknown[] = []
  renderAt(clientWith(async () => TRAINER, { updateTrainingSettings: async (input: unknown) => { calls.push(input); return input } }), '/settings')

  fireEvent.change(await screen.findByLabelText(/remind the team/i), { target: { value: '4' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))

  expect(await screen.findByRole('status')).toBeInTheDocument()
  expect(calls).toEqual([{ ...TRAINING_SETTINGS, attendance: { ...TRAINING_SETTINGS.attendance, reminderHoursBefore: 4 } }])
})

const WINTER_SETTINGS = '/settings?tab=winter'

test('a season start is picked by month and day, without a year nor a 29 February', async () => {
  const calls: TrainingSettings[] = []
  renderAt(clientWith(async () => TRAINER, { updateTrainingSettings: async (input: TrainingSettings) => { calls.push(input); return input } }), WINTER_SETTINGS)

  fireEvent.click(await screen.findByRole('combobox', { name: /starts every year on/i }))
  const calendar = within(await screen.findByRole('dialog'))
  // From October, the saved start, back to February
  for (let month = 10; month > 2; month--) fireEvent.click(calendar.getByRole('button', { name: /previous month/i }))
  expect(calendar.getByRole('grid', { name: 'February' })).toBeInTheDocument()
  expect(calendar.queryByText(/20\d\d/)).not.toBeInTheDocument()
  expect(calendar.queryByRole('button', { name: '29 February' })).not.toBeInTheDocument()
  fireEvent.click(calendar.getByRole('button', { name: '28 February' }))

  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  expect(await screen.findByRole('status')).toBeInTheDocument()
  expect(calls.map(({ seasons }) => seasons.winter.startDate)).toEqual([{ month: 2, day: 28 }])
})

test('a blank number is refused in plain words', async () => {
  renderAt(clientWith(async () => TRAINER), WINTER_SETTINGS)

  fireEvent.change(await screen.findByLabelText(/players needed/i), { target: { value: '' } })

  expect(await screen.findByRole('alert')).toHaveTextContent('must be a number')
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
})

test('an admin has the bot\'s settings in their own tab; a trainer has no such tab', async () => {
  const calls: unknown[] = []
  const { unmount } = renderAt(clientWith(async () => TRAINER), '/settings')
  await screen.findByRole('link', { name: WINTER_TAB })
  expect(screen.queryByRole('link', { name: BOT_TAB })).not.toBeInTheDocument()
  unmount()

  renderAt(clientWith(async () => ADMIN, { updateBotSettings: async (input: unknown) => { calls.push(input); return input } }), '/settings')
  fireEvent.click(await screen.findByRole('link', { name: BOT_TAB }))
  fireEvent.click(await screen.findByLabelText(/let AI write/i))
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))

  expect(await screen.findByRole('status')).toBeInTheDocument()
  expect(calls).toEqual([{ ...BOT_SETTINGS, llmEnabled: true }])
})

test('an admin sets how long training rows are kept, and the shared calendar\'s public link, https only', async () => {
  const calls: unknown[] = []
  renderAt(clientWith(async () => ADMIN, { updateBotSettings: async (input: unknown) => { calls.push(input); return input } }), BOT_PAGE)
  fireEvent.change(await screen.findByLabelText(/keep the training posts/i), { target: { value: '30' } })
  fireEvent.click(screen.getByLabelText(/delete them after that/i))
  const link = screen.getByLabelText(/public link/i)
  const address = 'cloud.example/p/abc'
  fireEvent.change(link, { target: { value: `http://${address}` } })
  expect(await screen.findByRole('alert')).toBeInTheDocument()

  fireEvent.change(link, { target: { value: `https://${address}` } })
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))

  expect(await screen.findByRole('status')).toBeInTheDocument()
  expect(calls).toEqual([{ ...BOT_SETTINGS, purge: { enabled: true, retentionDays: 30 }, sharedCalendarLink: `https://${address}` }])
})

test('after a save, of either half, the settings are read again', async () => {
  const reads = { training: 0, bot: 0 }
  const client = clientWith(async () => ADMIN, {
    trainingSettings: async () => { reads.training++; return TRAINING_SETTINGS },
    botSettings: async () => { reads.bot++; return BOT_SETTINGS }
  })
  const { unmount } = renderAt(client, '/settings')
  fireEvent.click(await screen.findByRole('button', { name: 'Save' }))
  expect(await screen.findByRole('status')).toBeInTheDocument()
  expect(reads).toEqual({ training: 2, bot: 0 })
  unmount()

  renderAt(client, BOT_PAGE)
  fireEvent.click(await screen.findByRole('button', { name: 'Save' }))
  expect(await screen.findByRole('status')).toBeInTheDocument()
  expect(reads).toEqual({ training: 2, bot: 2 })
})

test('a weekly training is on one of the seven weekdays, Sunday being day 0, and can be added or removed', async () => {
  const calls: TrainingSettings[] = []
  renderAt(clientWith(async () => TRAINER, { updateTrainingSettings: async (input: TrainingSettings) => { calls.push(input); return input } }), WINTER_SETTINGS)

  const [day] = await screen.findAllByRole('combobox', { name: 'Day' }) as [HTMLElement]
  expect(day).toHaveTextContent('Wednesday')
  fireEvent.click(day)
  expect((await screen.findAllByRole('option')).map(({ textContent }) => textContent)).toEqual(['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'])
  fireEvent.click(screen.getByRole('option', { name: 'Friday' }))
  await pick(screen.getByRole('combobox', { name: 'Start time' }), '20:15')
  fireEvent.click(screen.getByRole('button', { name: ADD_TRAINING }))
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))

  expect(await screen.findByRole('status')).toBeInTheDocument()
  expect(calls.map(({ seasons }) => seasons.winter.practices)).toEqual([[{ day: 5, time: { hour: 20, minute: 15 } }, { day: 0, time: { hour: 19, minute: 0 } }]])
  fireEvent.click(screen.getAllByRole('button', { name: 'Remove' })[0] as HTMLElement)
  expect(screen.getAllByRole('combobox', { name: 'Day' })).toHaveLength(1)
})

test('a map link left blank is saved as none', async () => {
  const calls: TrainingSettings[] = []
  renderAt(clientWith(async () => TRAINER, { updateTrainingSettings: async (input: TrainingSettings) => { calls.push(input); return input } }), WINTER_SETTINGS)

  const link = await screen.findByLabelText(/map link \(optional\)/i)
  fireEvent.change(link, { target: { value: 'https://maps.example' } })
  fireEvent.change(link, { target: { value: '' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))

  expect(await screen.findByRole('status')).toBeInTheDocument()
  expect(calls.map(({ seasons }) => seasons.winter.location.url)).toEqual([undefined])
})

test('a save the server refuses names each field it refuses', async () => {
  const issues = [{ path: ['attendance', 'reminderHoursBefore'], message: 'must be more than 0' }, { path: ['seasons', 'winter', 'minAttendance'], message: 'must be at least 1' }]
  renderAt(clientWith(async () => TRAINER, { updateTrainingSettings: async () => { throw new ORPCError('BAD_REQUEST', { data: { issues } }) } }), '/settings')

  fireEvent.change(await screen.findByLabelText(/remind the team/i), { target: { value: '4' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('attendance.reminderHoursBefore: must be more than 0; seasons.winter.minAttendance: must be at least 1')
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
})

test('a save refused without details shows its message', async () => {
  renderAt(clientWith(async () => ADMIN, { updateBotSettings: async () => { throw new ORPCError('BAD_REQUEST', { message: 'Nothing changed: the quiz has no chat' }) } }), BOT_PAGE)

  fireEvent.click(await screen.findByRole('button', { name: 'Save' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('Nothing changed: the quiz has no chat')
})

test('two weekly trainings on the same day are refused, and the rows stay those that would be saved', async () => {
  renderAt(clientWith(async () => TRAINER), WINTER_SETTINGS)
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

test('an invalid setting on another tab is named, as it keeps Save off', async () => {
  renderAt(clientWith(async () => TRAINER), WINTER_SETTINGS)

  fireEvent.change(await screen.findByLabelText(/players needed/i), { target: { value: '' } })
  expect(screen.getByRole('alert')).not.toHaveTextContent(WINTER_TAB)
  fireEvent.click(screen.getByRole('link', { name: 'Reminders' }))

  await waitFor(() => { expect(screen.getByRole('alert')).toHaveTextContent(WINTER_TAB) })
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
})

test('a change after a save is not shown as saved', async () => {
  renderAt(clientWith(async () => TRAINER), '/settings')

  fireEvent.click(await screen.findByRole('button', { name: 'Save' }))
  expect(await screen.findByRole('status')).toBeInTheDocument()
  fireEvent.change(screen.getByLabelText(/remind the team/i), { target: { value: '4' } })

  await waitFor(() => { expect(screen.queryByRole('status')).not.toBeInTheDocument() })
})
