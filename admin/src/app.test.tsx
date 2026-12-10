import { ORPCError } from '@orpc/client'
import { RouterProvider, createMemoryHistory } from '@tanstack/react-router'
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { type ApiClient, orpcFor } from './orpc'
import { createAppRouter } from './router'

type Me = Awaited<ReturnType<ApiClient['me']>>
type Overview = Awaited<ReturnType<ApiClient['overview']>>
type Trainings = Awaited<ReturnType<ApiClient['trainings']>>
type TeamSettings = Awaited<ReturnType<ApiClient['settings']>>

// The library boundary: the stand-in implements only the procedures the pages call
const clientWith = (me: () => Promise<Me>, procedures: Partial<Record<keyof ApiClient, unknown>> = {}) =>
  ({ me, overview: async () => OVERVIEW, trainings: async () => TRAININGS, settings: async () => SETTINGS, ...procedures }) as unknown as ApiClient

const renderAt = (client: ApiClient, path = '/') =>
  render(<RouterProvider router={createAppRouter(orpcFor(client), createMemoryHistory({ initialEntries: [path] }))} />)

const ADMIN: Me = { telegramId: '2', name: 'Alex', role: 'admin' }
const PLACE = { name: 'Beach Courts' }
const POST_LINK = 'https://t.me/c/1234/42'
const TRAININGS_PAGE = '/trainings'
const OVERVIEW: Overview = {
  training: { scheduledAt: new Date(2027, 5, 9, 19, 0), startsAt: new Date(2027, 5, 9, 19, 30), location: PLACE, season: 'summer', state: 'moved' },
  announcement: { state: 'posted', link: POST_LINK },
  count: { count: 5, threshold: 8 },
  checks: { attendanceReminder: { state: 'armed', at: new Date(2027, 5, 9, 16, 30) } },
  quiz: { enabled: true, mode: 'outdoor', answerDue: null },
  health: { telegram: { status: 'ok' }, mtproto: { status: 'down', error: 'disconnected' } },
  version: '9.9.9',
  startedAt: new Date(2027, 5, 1)
}
const NEXT = new Date(2027, 5, 9, 19, 0)
const SEASON = { startDate: { month: 4, day: 1 }, location: PLACE, practices: [{ day: 3, time: { hour: 19, minute: 30 } }], minAttendance: 8, keyRequestEnabled: false, throwingMinutesBefore: 15 }
const SETTINGS: TeamSettings = {
  attendance: { reminderHoursBefore: 3, cancelHoursBefore: 1 },
  seasons: { winter: { ...SEASON, startDate: { month: 10, day: 1 } }, summer: SEASON },
  enableTrainerMessages: true, llmEnabled: false, rulesQuiz: { enabled: true, answerDelayMinutes: 60, signalsEveryOther: false }
}
const TRAININGS: Trainings = [
  { scheduledAt: NEXT, startsAt: NEXT, location: PLACE, season: 'summer', state: 'regular', announced: { link: POST_LINK, count: 5, threshold: 8 } },
  { scheduledAt: new Date(2027, 5, 13, 19, 0), startsAt: new Date(2027, 5, 13, 19, 0), location: PLACE, season: 'summer', state: 'cancelled', announced: null }
]

test('signed out, the panel offers the Telegram login', async () => {
  renderAt(clientWith(async () => { throw new ORPCError('UNAUTHORIZED') }))

  expect(await screen.findByRole('link', { name: /log in with telegram/i })).toHaveAttribute('href', '/auth/login')
})

test('signed in, the layout shows the admin and their role, and a logout', async () => {
  renderAt(clientWith(async () => ADMIN))

  expect(await screen.findByText(/Alex · admin/)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /log out/i })).toHaveAttribute('href', '/auth/logout')
})

test('someone no longer in the admin chat is told so, with no page behind', async () => {
  renderAt(clientWith(async () => { throw new ORPCError('FORBIDDEN') }))

  expect(await screen.findByText(/only members of the admin chat/i)).toBeInTheDocument()
  expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
})

test('an unknown deep link shows the not found page inside the layout', async () => {
  renderAt(clientWith(async () => ADMIN), '/nowhere')

  expect(await screen.findByText(/page not found/i)).toBeInTheDocument()
  expect(screen.getByText(/Alex · admin/)).toBeInTheDocument()
})

test('the overview shows the next training, the count against the players needed, and each dependency', async () => {
  renderAt(clientWith(async () => ADMIN))

  expect(await screen.findByText(PLACE.name)).toBeInTheDocument()
  expect(screen.getByText(/Summer season · Moved/)).toBeInTheDocument()
  expect(screen.getByText('Players in: 5 / 8')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Posted' })).toHaveAttribute('href', POST_LINK)
  expect(screen.getByText('MTProto: down')).toHaveAttribute('title', 'disconnected')
})

test('the trainings page lists each training with its status and count, and offers what applies to it', async () => {
  renderAt(clientWith(async () => ADMIN), TRAININGS_PAGE)

  expect(await screen.findByRole('link', { name: '5 / 8 in' })).toHaveAttribute('href', POST_LINK)
  expect(screen.getByText('Cancelled')).toBeInTheDocument()
  expect(screen.getAllByRole('button', { name: 'Undo' })).toHaveLength(1)
})

test('a cancel asks for confirmation first, then calls the API once with the training', async () => {
  const calls: unknown[] = []
  renderAt(clientWith(async () => ADMIN, { cancelTraining: async (input: unknown) => { calls.push(input); return { training: TRAININGS[0], teamTold: true } } }), TRAININGS_PAGE)

  fireEvent.click((await screen.findAllByRole('button', { name: 'Cancel' }))[0] as HTMLElement)
  expect(calls).toHaveLength(0)
  fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))

  await screen.findAllByRole('button', { name: 'Cancel' })
  expect(calls).toEqual([{ scheduledAt: NEXT }])
})

test('a refused move shows what is wrong and keeps the form open', async () => {
  const refusal = new ORPCError('BAD_REQUEST', { message: 'Input validation failed', data: { issues: [{ message: 'Give a new time, a new place, or both' }] } })
  renderAt(clientWith(async () => ADMIN, { moveTraining: async () => { throw refusal } }), TRAININGS_PAGE)

  fireEvent.click((await screen.findAllByRole('button', { name: 'Move' }))[0] as HTMLElement)
  fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(/new time, a new place/)
  expect(screen.getByRole('button', { name: 'Confirm' })).toBeInTheDocument()
})

test('an invalid setting is refused in the form, with the schema message, before any call', async () => {
  const calls: unknown[] = []
  renderAt(clientWith(async () => ADMIN, { updateSettings: async (input: unknown) => { calls.push(input); return input } }), '/settings')

  fireEvent.change(await screen.findByLabelText(/cancellation, hours before/i), { target: { value: '5' } })

  expect(await screen.findByRole('alert')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
  expect(calls).toHaveLength(0)
})

test('a valid save sends the whole settings with the change', async () => {
  const calls: unknown[] = []
  renderAt(clientWith(async () => ADMIN, { updateSettings: async (input: unknown) => { calls.push(input); return input } }), '/settings')

  fireEvent.change(await screen.findByLabelText(/reminder, hours before/i), { target: { value: '4' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))

  expect(await screen.findByRole('status')).toBeInTheDocument()
  expect(calls).toEqual([{ ...SETTINGS, attendance: { ...SETTINGS.attendance, reminderHoursBefore: 4 } }])
})
