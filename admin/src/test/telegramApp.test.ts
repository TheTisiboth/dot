import { afterEach, expect, test, vi } from 'vitest'
import { enterFromTelegram } from '@/app/telegramApp'

const INIT_DATA = 'user=%7B%22id%22%3A5%7D&auth_date=1&hash=ab'

const openedByTelegram = (path: string) => { window.history.replaceState(null, '', `${path}#tgWebAppData=${encodeURIComponent(INIT_DATA)}&tgWebAppVersion=8.0`) }

afterEach(() => { vi.unstubAllGlobals(); window.history.replaceState(null, '', '/') })

test('opened as the Mini App, the panel logs in with the launch data, then goes to the page the link named, the data gone from the address', async () => {
  const fetch = vi.fn(async () => Response.json({ to: `${window.location.origin}/tournaments/12` }))
  vi.stubGlobal('fetch', fetch)
  openedByTelegram('/')

  await enterFromTelegram()

  expect(fetch).toHaveBeenCalledWith('/auth/telegram-app', { method: 'POST', body: INIT_DATA })
  expect(`${window.location.pathname}${window.location.hash}`).toBe('/tournaments/12')
})

test('a refused Mini App login stays on the page opened, without the launch data', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('Login failed', { status: 400 })))
  openedByTelegram('/quiz?difficulty=hard')

  await enterFromTelegram()

  expect(`${window.location.pathname}${window.location.search}${window.location.hash}`).toBe('/quiz?difficulty=hard')
})

test('opened anywhere else, the panel calls nothing', async () => {
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  window.history.replaceState(null, '', '/quiz#section')

  await enterFromTelegram()

  expect(fetch).not.toHaveBeenCalled()
})
