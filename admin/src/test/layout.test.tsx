import { ORPCError } from '@orpc/client'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test } from 'vitest'
import { ADMIN, type Me, OVERVIEW, PLACE, PLAYER, REQUESTS_PAGE, TRAINER, TRAININGS_PAGE } from './fixtures'
import { clientWith, renderAt } from './render'

const DISC = 'img[class*="animate-fly"]'

const PAGE = '/quiz?difficulty=hard'

// Signed out on PAGE: where the login button goes
const loginLink = async () => {
  renderAt(clientWith(async () => { throw new ORPCError('UNAUTHORIZED') }), PAGE)
  const link = await screen.findByRole('link', { name: /log in with telegram/i })
  return new URL(link.getAttribute('href') ?? '', 'https://panel.example')
}

test('signed out, the panel offers the Telegram login, which comes back to the page that was opened', async () => {
  const { pathname, searchParams } = await loginLink()
  expect(pathname).toBe('/auth/login')
  expect(searchParams.get('to')).toBe(PAGE)
})

test('signed out inside Telegram, the same login opens the page in the bot\'s Mini App instead', async () => {
  Object.assign(window, { TelegramWebviewProxy: {} })
  const { pathname, searchParams } = await loginLink()
  expect(pathname).toBe('/auth/telegram-app')
  expect(searchParams.get('to')).toBe(PAGE)
})

afterEach(() => { Reflect.deleteProperty(window, 'TelegramWebviewProxy') })

test('signed in, the layout shows the admin and their role, and a logout', async () => {
  renderAt(clientWith(async () => ADMIN))

  expect(await screen.findByText('Alex')).toBeInTheDocument()
  expect(screen.getByText('admin')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /log out/i })).toHaveAttribute('href', '/auth/logout')
})

test('the header shows the profile photo when Telegram shares one', async () => {
  const picture = 'https://cdn.example/alex.jpg'
  const { container } = renderAt(clientWith(async () => ({ ...ADMIN, picture })))

  await screen.findByText('Alex')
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

  expect(await menuOf(PLAYER)).toEqual({ links: ['Overview', 'Calendar', 'Tournaments', 'Tactics', 'Stats', 'Quiz', REQUESTS_PAGE], health: false })
  expect(await menuOf(TRAINER)).toEqual({ links: ['Overview', 'Calendar', 'Trainings', 'Tournaments', 'Tactics', 'Stats', 'Quiz', REQUESTS_PAGE, 'Settings'], health: false })
  expect(await menuOf(ADMIN)).toEqual({ links: ['Overview', 'Calendar', 'Trainings', 'Tournaments', 'Tactics', 'Stats', 'Quiz', REQUESTS_PAGE, 'Settings'], health: true })
})

test('the menu button opens the pages of the role, who is logged in and the logout, and closes once a page is picked', async () => {
  renderAt(clientWith(async () => PLAYER))
  await screen.findByText(PLACE.name)
  const pages = within(screen.getByRole('navigation')).getAllByRole('link').map(link => link.textContent)

  await userEvent.click(screen.getByRole('button', { name: 'Menu' }))
  const menu = within(await screen.findByRole('dialog', { name: 'Menu' }))
  expect(within(menu.getByRole('navigation')).getAllByRole('link').map(link => link.textContent)).toEqual([...pages, 'Log out'])
  expect(menu.getByText(/Kim · user/)).toBeInTheDocument()
  expect(menu.getByRole('link', { name: /log out/i })).toHaveAttribute('href', '/auth/logout')

  await userEvent.click(menu.getByRole('link', { name: 'Quiz' }))
  await waitFor(() => { expect(screen.queryByRole('dialog')).not.toBeInTheDocument() })
  expect(await screen.findByRole('link', { name: 'Quiz' })).toHaveAttribute('data-status', 'active')
})

test('a page the role does not open says so inside the layout, with a way back', async () => {
  renderAt(clientWith(async () => PLAYER, { trainings: async () => { throw new ORPCError('FORBIDDEN') } }), TRAININGS_PAGE)

  expect(await screen.findByText(/do not have access to this page/i)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /back to the overview/i })).toHaveAttribute('href', '/')
  expect(screen.getByText('Kim')).toBeInTheDocument()
})

test('an unknown deep link shows the not found page inside the layout', async () => {
  renderAt(clientWith(async () => ADMIN), '/nowhere')

  expect(await screen.findByText(/page not found/i)).toBeInTheDocument()
  expect(screen.getByText('Alex')).toBeInTheDocument()
})

test('the tram of the scene has a stop of its own for each page of the menu, a page under one stopping there too', async () => {
  const tramAt = async (path: string) => {
    const { container, unmount } = renderAt(clientWith(async () => ADMIN), path)
    await screen.findByText('Alex')
    const position = container.querySelector<HTMLElement>('div.cursor-pointer.bg-repeat-x')?.style.backgroundPositionX
    unmount()
    return position
  }
  const menu = ['/', '/calendar', '/trainings', '/tournaments', '/stats', '/quiz', '/requests', '/settings']

  const stops: Array<string | undefined> = []
  for (const path of menu) stops.push(await tramAt(path))
  expect(new Set(stops).size).toBe(menu.length)
  expect(await tramAt('/quiz/new')).toBe(stops[menu.indexOf('/quiz')])
})

test('the dog of the scene catches the disc, throws it back after a pause, then it comes again', async () => {
  const { container } = renderAt(clientWith(async () => ADMIN))
  await screen.findByText('Alex')
  const disc = container.querySelector<HTMLElement>(DISC) ?? expect.fail('no disc')
  const flight = () => ({ out: disc.className.includes('fly-out'), pause: parseFloat(disc.style.animationDelay) })

  // jsdom has no AnimationEvent, so React listens to the prefixed name there
  const land = () => fireEvent(disc, new Event('webkitAnimationEnd', { bubbles: true }))

  expect(flight().out).toBe(false)
  land()
  expect(flight().out).toBe(true)
  expect(flight().pause).toBeGreaterThanOrEqual(10)
  land()
  expect(flight().out).toBe(false)
})

test('a tap on the dog of the scene throws the disc at once, and is left out while it flies', async () => {
  const { container } = renderAt(clientWith(async () => ADMIN))
  await screen.findByText('Alex')
  const find = (selector: string) => container.querySelector<HTMLElement>(selector) ?? expect.fail(`no ${selector}`)
  const disc = () => find(DISC)
  const tap = async () => { await userEvent.click(find('img[class*="animate-toss"], img[class*="animate-catch"]')) }

  fireEvent(disc(), new Event('webkitAnimationStart', { bubbles: true }))
  const flying = disc()
  await tap()
  expect(disc()).toBe(flying)

  fireEvent(disc(), new Event('webkitAnimationEnd', { bubbles: true }))
  expect(parseFloat(disc().style.animationDelay)).toBeGreaterThanOrEqual(10)
  await tap()
  expect(disc().className).toContain('fly-out')
  expect(parseFloat(disc().style.animationDelay)).toBeLessThan(1)
})

test('the dog of the scene barks at each tap, also while the disc flies', async () => {
  const { container } = renderAt(clientWith(async () => ADMIN))
  await screen.findByText('Alex')
  const find = (selector: string) => container.querySelector<HTMLElement>(selector) ?? expect.fail(`no ${selector}`)
  const bark = () => container.querySelector('[class*="animate-say"]')
  const tap = async () => { await userEvent.click(find('img[class*="animate-toss"], img[class*="animate-catch"]')) }

  expect(bark()).toBeNull()
  await tap()
  const first = bark()
  expect(first).toHaveTextContent(/wuff/i)

  fireEvent(find(DISC), new Event('webkitAnimationStart', { bubbles: true }))
  await tap()
  expect(bark()).toHaveTextContent(/wuff/i)
  expect(bark()).not.toBe(first)
})

test('the name of the logo leads back to the overview', async () => {
  renderAt(clientWith(async () => ADMIN), PAGE)

  expect(await screen.findByRole('link', { name: 'dot' })).toHaveAttribute('href', '/')
})

test('petting the logo makes the dog bark, and only the fifth time brings the Dackel', async () => {
  const { container } = renderAt(clientWith(async () => ADMIN))
  const logo = await screen.findByRole('button', { name: /pet the dog/i })
  const bark = () => container.querySelector('[aria-live]')?.textContent
  const dackels = () => container.querySelectorAll('img[class*="animate-walk"]').length

  const barks: Array<string | undefined> = []
  for (let pet = 1; pet < 5; pet++) {
    await userEvent.click(logo)
    barks.push(bark())
  }
  expect(new Set(barks).size).toBe(4)
  expect(dackels()).toBe(0)

  await userEvent.click(logo)
  expect(dackels()).toBe(1)
  expect(bark()).toMatch(/dackel/i)
})

test('the dog of the logo finishes its jump after the mouse left, also when petted meanwhile', async () => {
  const { container } = renderAt(clientWith(async () => ADMIN))
  const logo = await screen.findByRole('button', { name: /pet the dog/i })
  const jumping = () => logo.querySelector('[class*="animate-jump"]')
  const ends = (element: Element) => fireEvent(element, new Event('webkitAnimationEnd', { bubbles: true }))

  await userEvent.hover(logo)
  await userEvent.click(logo)
  await userEvent.unhover(logo)
  ends(container.querySelector('header img[class*="animate-flip"]') ?? expect.fail('not petted'))
  ends(jumping() ?? expect.fail('no jump'))
  expect(jumping()).toBeNull()

  await userEvent.hover(logo)
  expect(jumping()).not.toBeNull()
})
