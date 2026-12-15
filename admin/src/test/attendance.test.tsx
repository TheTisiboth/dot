import { screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { ADMIN, ATTENDANCE } from './fixtures'
import { clientWith, renderAt } from './render'

afterEach(() => { vi.restoreAllMocks() })

test('the attendance page reads the year from the URL and shows its summary', async () => {
  const years: number[] = []
  renderAt(clientWith(async () => ADMIN, { attendance: async ({ year }: { year: number }) => { years.push(year); return ATTENDANCE } }), '/stats?year=2026')

  expect(await screen.findByText('Cancelled: 1')).toBeInTheDocument()
  expect(screen.getByText(/Wednesday: 9\.0 players on average \(1 training\)/)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: '2027' })).toHaveAttribute('href', '/stats?year=2027')
  // Read twice when the page's chunk takes over a second to load
  expect(new Set(years)).toEqual(new Set([2026]))
})

test('a year with no record shows an empty state', async () => {
  renderAt(clientWith(async () => ADMIN, { attendance: async () => ({ ...ATTENDANCE, records: [], summary: { held: 0, lowAttendance: 0, cancelled: 0, average: null, byWeekday: [] } }) }), '/stats?year=2025')

  expect(await screen.findByText(/no training recorded in 2025/i)).toBeInTheDocument()
})

test('the line of the players needed runs across the whole chart, drawn at once', async () => {
  // jsdom has no layout: without a size the chart is not drawn
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(800)
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(320)
  const { container } = renderAt(clientWith(async () => ADMIN), '/stats?year=2026')

  const line = await waitFor(() => container.querySelector('.recharts-line-curve') ?? expect.fail('no line'))
  const grid = container.querySelector('.recharts-cartesian-grid-horizontal line')
  const xs = [...(line.getAttribute('d') ?? '').matchAll(/[ML]([\d.]+),/g)].map(([, x]) => Number(x))
  expect([Math.min(...xs), Math.max(...xs)]).toEqual([Number(grid?.getAttribute('x1')), Number(grid?.getAttribute('x2'))])
  expect(line).toHaveAttribute('stroke-dasharray', '4 4')
})

test('a link to the former attendance page opens its tab, on the same year', async () => {
  const years: number[] = []
  renderAt(clientWith(async () => ADMIN, { attendance: async ({ year }: { year: number }) => { years.push(year); return ATTENDANCE } }), '/attendance?year=2026')

  expect(await screen.findByText('Cancelled: 1')).toBeInTheDocument()
  expect(new Set(years)).toEqual(new Set([2026]))
})
