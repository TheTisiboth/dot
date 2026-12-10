import { ORPCError } from '@orpc/client'
import { RouterProvider, createMemoryHistory } from '@tanstack/react-router'
import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { type ApiClient, orpcFor } from './orpc'
import { createAppRouter } from './router'

type Me = Awaited<ReturnType<ApiClient['me']>>
type Overview = Awaited<ReturnType<ApiClient['overview']>>

// The library boundary: the stand-in implements only the procedures the pages call
const clientWith = (me: () => Promise<Me>, overview = async () => OVERVIEW) => ({ me, overview }) as unknown as ApiClient

const renderAt = (client: ApiClient, path = '/') =>
  render(<RouterProvider router={createAppRouter(orpcFor(client), createMemoryHistory({ initialEntries: [path] }))} />)

const ADMIN: Me = { telegramId: '2', name: 'Alex', role: 'admin' }
const OVERVIEW: Overview = {
  training: { startsAt: new Date(2027, 5, 9, 19, 30), location: { name: 'Beach Courts' }, season: 'summer', state: 'moved' },
  announcement: { state: 'posted', link: 'https://t.me/c/1234/42' },
  count: { count: 5, threshold: 8 },
  checks: { attendanceReminder: { state: 'armed', at: new Date(2027, 5, 9, 16, 30) } },
  quiz: { enabled: true, mode: 'outdoor', answerDue: null },
  health: { telegram: { status: 'ok' }, mtproto: { status: 'down', error: 'disconnected' } },
  version: '9.9.9',
  startedAt: new Date(2027, 5, 1)
}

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

  expect(await screen.findByText('Beach Courts')).toBeInTheDocument()
  expect(screen.getByText(/Summer season · Moved/)).toBeInTheDocument()
  expect(screen.getByText('Players in: 5 / 8')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Posted' })).toHaveAttribute('href', 'https://t.me/c/1234/42')
  expect(screen.getByText('MTProto: down')).toHaveAttribute('title', 'disconnected')
})
