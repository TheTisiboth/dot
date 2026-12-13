import { ORPCError } from '@orpc/client'
import { fireEvent, screen, within } from '@testing-library/react'
import { expect, test } from 'vitest'
import { ADMIN, BOT_SETTINGS, BOT_TAB, TRAINER, TRAINING_SETTINGS, type TrainingSettings } from './fixtures'
import { clientWith, renderAt } from './render'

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

  fireEvent.click(await screen.findByRole('button', { description: /starts every year on/i }))
  const calendar = within(await screen.findByRole('dialog'))
  fireEvent.change(calendar.getByRole('combobox'), { target: { value: '1' } })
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
  await screen.findByRole('link', { name: 'Winter season' })
  expect(screen.queryByRole('link', { name: BOT_TAB })).not.toBeInTheDocument()
  unmount()

  renderAt(clientWith(async () => ADMIN, { updateBotSettings: async (input: unknown) => { calls.push(input); return input } }), '/settings')
  fireEvent.click(await screen.findByRole('link', { name: BOT_TAB }))
  fireEvent.click(await screen.findByLabelText(/let AI write/i))
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))

  expect(await screen.findByRole('status')).toBeInTheDocument()
  expect(calls).toEqual([{ ...BOT_SETTINGS, llmEnabled: true }])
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

  renderAt(client, '/settings?tab=bot')
  fireEvent.click(await screen.findByRole('button', { name: 'Save' }))
  expect(await screen.findByRole('status')).toBeInTheDocument()
  expect(reads).toEqual({ training: 2, bot: 2 })
})

test('a weekly training is on one of the seven weekdays, Sunday being day 0, and can be added or removed', async () => {
  const calls: TrainingSettings[] = []
  renderAt(clientWith(async () => TRAINER, { updateTrainingSettings: async (input: TrainingSettings) => { calls.push(input); return input } }), WINTER_SETTINGS)

  const [day] = await screen.findAllByLabelText('Day') as [HTMLElement]
  expect(within(day).getAllByRole('option').map(({ textContent }) => textContent)).toEqual(['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'])
  expect(day).toHaveDisplayValue('Wednesday')
  fireEvent.change(day, { target: { value: '5' } })
  fireEvent.change(screen.getByLabelText('Start time'), { target: { value: '20:05' } })
  fireEvent.click(screen.getByRole('button', { name: 'Add a weekly training' }))
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))

  expect(await screen.findByRole('status')).toBeInTheDocument()
  expect(calls.map(({ seasons }) => seasons.winter.practices)).toEqual([[{ day: 5, time: { hour: 20, minute: 5 } }, { day: 0, time: { hour: 19, minute: 0 } }]])
  fireEvent.click(screen.getAllByRole('button', { name: 'Remove' })[0] as HTMLElement)
  expect(screen.getAllByLabelText('Day')).toHaveLength(1)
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
  renderAt(clientWith(async () => ADMIN, { updateBotSettings: async () => { throw new ORPCError('BAD_REQUEST', { message: 'Nothing changed: the quiz has no chat' }) } }), '/settings?tab=bot')

  fireEvent.click(await screen.findByRole('button', { name: 'Save' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('Nothing changed: the quiz has no chat')
})
