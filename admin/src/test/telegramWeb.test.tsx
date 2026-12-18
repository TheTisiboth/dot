import { render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { OpenInTab } from '@/components/errorPage'
import { startPage } from '@/telegramApp'

// As Telegram Web loads the Mini App in its frame: the link's startapp= value is in the launch data
const launchedWith = (startParam?: string) => {
  const launch = new URLSearchParams({ auth_date: '1', ...(startParam !== undefined && { start_param: startParam }) })
  window.history.replaceState(null, '', `/#tgWebAppData=${encodeURIComponent(launch.toString())}&tgWebAppVersion=8.0`)
}
// UTF-8, as the server's Buffer writes it
const startParamOf = (page: string) => btoa(String.fromCharCode(...new TextEncoder().encode(page))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')

afterEach(() => { window.history.replaceState(null, '', '/') })

test('in Telegram Web\'s frame, the panel offers only to open itself in a new tab', () => {
  render(<OpenInTab href="https://panel.example/tournaments/12" />)

  const link = screen.getByRole('link', { name: /open the panel in a new tab/i })
  expect(link).toHaveAttribute('href', 'https://panel.example/tournaments/12')
  expect(link).toHaveAttribute('target', '_blank')
  expect(screen.queryByRole('link', { name: /log in/i })).not.toBeInTheDocument()
})

test('the new tab opens on the page the Mini App link named, search included', () => {
  launchedWith(startParamOf('/quiz?difficulty=hard&q=ü'))
  expect(startPage()).toBe(`${window.location.origin}/quiz?difficulty=hard&q=%C3%BC`)
})

test('a link that named no page, another site, or nothing readable opens the overview', () => {
  for (const startParam of [undefined, '', startParamOf('https://evil.example/'), startParamOf('//evil.example'), '!!!']) {
    launchedWith(startParam)
    expect(startPage(), String(startParam)).toBe(`${window.location.origin}/`)
  }
})
