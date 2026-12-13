import { ORPCError } from '@orpc/client'
import { screen, within } from '@testing-library/react'
import { expect, test } from 'vitest'
import { ADMIN, type Me, OVERVIEW, PLACE, PLAYER, REQUESTS_PAGE, TRAINER, TRAININGS_PAGE } from './fixtures'
import { clientWith, renderAt } from './render'

test('signed out, the panel offers the Telegram login, which comes back to the page that was opened', async () => {
  renderAt(clientWith(async () => { throw new ORPCError('UNAUTHORIZED') }), '/quiz?difficulty=hard')

  const link = await screen.findByRole('link', { name: /log in with telegram/i })
  const { pathname, searchParams } = new URL(link.getAttribute('href') ?? '', 'https://panel.example')
  expect(pathname).toBe('/auth/login')
  expect(searchParams.get('to')).toBe('/quiz?difficulty=hard')
})

test('signed in, the layout shows the admin and their role, and a logout', async () => {
  renderAt(clientWith(async () => ADMIN))

  expect(await screen.findByText(/Alex · admin/)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /log out/i })).toHaveAttribute('href', '/auth/logout')
})

test('the header shows the profile photo when Telegram shares one', async () => {
  const picture = 'https://cdn.example/alex.jpg'
  const { container } = renderAt(clientWith(async () => ({ ...ADMIN, picture })))

  await screen.findByText(/Alex · admin/)
  expect(container.querySelector(`header img[src="${picture}"]`)).toBeInTheDocument()
})

test('someone in none of the chats is told so, with no page behind', async () => {
  renderAt(clientWith(async () => { throw new ORPCError('FORBIDDEN') }))

  expect(await screen.findByText(/only members of the team chat/i)).toBeInTheDocument()
  expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
})

test('the menu holds the pages the role opens, and the health card is for admins', async () => {
  const menuOf = async (me: Me) => {
    const { unmount } = renderAt(clientWith(async () => me, { overview: async () => ({ ...OVERVIEW, bot: me.permissions.includes('seeBotHealth') ? OVERVIEW.bot : null }) }))
    await screen.findByText(PLACE.name)
    const links = within(screen.getByRole('navigation')).getAllByRole('link').map(link => link.textContent)
    const health = screen.queryByText('Bot health') !== null
    unmount()
    return { links, health }
  }

  expect(await menuOf(PLAYER)).toEqual({ links: ['Overview', 'Attendance', 'Quiz', REQUESTS_PAGE], health: false })
  expect(await menuOf(TRAINER)).toEqual({ links: ['Overview', 'Trainings', 'Attendance', 'Quiz', REQUESTS_PAGE, 'Settings'], health: false })
  expect(await menuOf(ADMIN)).toEqual({ links: ['Overview', 'Trainings', 'Attendance', 'Quiz', REQUESTS_PAGE, 'Settings'], health: true })
})

test('a page the role does not open says so inside the layout, with a way back', async () => {
  renderAt(clientWith(async () => PLAYER, { trainings: async () => { throw new ORPCError('FORBIDDEN') } }), TRAININGS_PAGE)

  expect(await screen.findByText(/do not have access to this page/i)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /back to the overview/i })).toHaveAttribute('href', '/')
  expect(screen.getByText(/Kim · user/)).toBeInTheDocument()
})

test('an unknown deep link shows the not found page inside the layout', async () => {
  renderAt(clientWith(async () => ADMIN), '/nowhere')

  expect(await screen.findByText(/page not found/i)).toBeInTheDocument()
  expect(screen.getByText(/Alex · admin/)).toBeInTheDocument()
})
