import { screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { ADMIN, ATTENDANCE, TRAINER } from './fixtures'
import { clientWith, pick, renderAt } from './render'

const YEAR_PAGE = '/stats?year=2026'
const WHOSE = 'Attendance of'
const CANCELLED = 'Cancelled: 1'

afterEach(() => { vi.restoreAllMocks() })

test('the attendance page reads the year from the URL and shows its summary', async () => {
  const years: number[] = []
  renderAt(clientWith(async () => ADMIN, { attendance: async ({ year }: { year: number }) => { years.push(year); return ATTENDANCE } }), YEAR_PAGE)

  expect(await screen.findByText(CANCELLED)).toBeInTheDocument()
  expect(screen.getByText(/Wednesday: 9\.0 players on average \(1 training\)/)).toBeInTheDocument()
  // Read twice when the page's chunk takes over a second to load
  expect(new Set(years)).toEqual(new Set([2026]))

  await pick(screen.getByRole('combobox', { name: 'Year' }), '2027')
  await waitFor(() => { expect(years).toContain(2027) })
})

test('the chart is everyone\'s until you ask for yours, and the choice survives a change of year', async () => {
  renderAt(clientWith(async () => ADMIN), YEAR_PAGE)

  expect(await screen.findByRole('combobox', { name: WHOSE })).toHaveTextContent('Everyone')
  expect(screen.getByText('Enough players: 1')).toBeInTheDocument()

  await pick(screen.getByRole('combobox', { name: WHOSE }), 'Just me')

  expect(await screen.findByText(/1 of 1 training \(100%\)/)).toBeInTheDocument()
  expect(screen.getByText('You were in: 1')).toBeInTheDocument()
  expect(screen.queryByText(/No data/)).not.toBeInTheDocument()
  await pick(screen.getByRole('combobox', { name: 'Year' }), '2027')
  await waitFor(() => { expect(screen.getByRole('combobox', { name: 'Year' })).toHaveTextContent('2027') })
  expect(screen.getByRole('combobox', { name: WHOSE })).toHaveTextContent('Just me')
})

test('a training whose 👍 are not kept is neither in nor out', async () => {
  const [held] = ATTENDANCE.records
  const unknown = { ...held, trainingAt: new Date(2026, 4, 27, 19, 30), joined: null }
  renderAt(clientWith(async () => ADMIN, { attendance: async () => ({ ...ATTENDANCE, records: [unknown, ...ATTENDANCE.records] }) }), '/stats?year=2026&who=me')

  expect(await screen.findByText('No data: 1')).toBeInTheDocument()
  expect(screen.getByText('You were not in: 0')).toBeInTheDocument()
})

test('a guest, who has no attendance, gets everyone\'s without the choice', async () => {
  renderAt(clientWith(async () => ({ ...TRAINER, role: 'guest' }), { attendance: async () => ({ ...ATTENDANCE, mine: null }) }), '/stats?year=2026&who=me')

  expect(await screen.findByText('Enough players: 1')).toBeInTheDocument()
  expect(screen.queryByRole('combobox', { name: WHOSE })).not.toBeInTheDocument()
})

test('a year with no record shows an empty state', async () => {
  renderAt(clientWith(async () => ADMIN, { attendance: async () => ({ ...ATTENDANCE, records: [], summary: { held: 0, lowAttendance: 0, cancelled: 0, average: null, byWeekday: [] } }) }), '/stats?year=2025')

  expect(await screen.findByText(/no training recorded in 2025/i)).toBeInTheDocument()
})

test('the line of the players needed runs across the whole chart, drawn at once', async () => {
  // jsdom has no layout: without a size the chart is not drawn
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(800)
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(320)
  const { container } = renderAt(clientWith(async () => ADMIN), YEAR_PAGE)

  const line = await waitFor(() => container.querySelector('.recharts-line-curve') ?? expect.fail('no line'))
  const grid = container.querySelector('.recharts-cartesian-grid-horizontal line')
  const xs = [...(line.getAttribute('d') ?? '').matchAll(/[ML]([\d.]+),/g)].map(([, x]) => Number(x))
  expect([Math.min(...xs), Math.max(...xs)]).toEqual([Number(grid?.getAttribute('x1')), Number(grid?.getAttribute('x2'))])
  expect(line).toHaveAttribute('stroke-dasharray', '4 4')
})

test('a link to the former attendance page opens its tab, on the same year', async () => {
  const years: number[] = []
  renderAt(clientWith(async () => ADMIN, { attendance: async ({ year }: { year: number }) => { years.push(year); return ATTENDANCE } }), '/attendance?year=2026')

  expect(await screen.findByText(CANCELLED)).toBeInTheDocument()
  expect(new Set(years)).toEqual(new Set([2026]))
})

test('a stats address with an unknown tab or year opens the attendance of this year', async () => {
  const years: number[] = []
  renderAt(clientWith(async () => ADMIN, { attendance: async ({ year }: { year: number }) => { years.push(year); return ATTENDANCE } }), '/stats?tab=nope&year=soon')

  expect(await screen.findByText(CANCELLED)).toBeInTheDocument()
  expect(new Set(years)).toEqual(new Set([new Date().getFullYear()]))
})
