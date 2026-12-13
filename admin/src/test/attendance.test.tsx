import { screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { ADMIN, ATTENDANCE } from './fixtures'
import { clientWith, renderAt } from './render'

test('the attendance page reads the year from the URL and shows its summary', async () => {
  const years: number[] = []
  renderAt(clientWith(async () => ADMIN, { attendance: async ({ year }: { year: number }) => { years.push(year); return ATTENDANCE } }), '/attendance?year=2026')

  expect(await screen.findByText('Cancelled: 1')).toBeInTheDocument()
  expect(screen.getByText(/Wednesday: 9\.0 players on average \(1 training\)/)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: '2027' })).toHaveAttribute('href', '/attendance?year=2027')
  // Read twice when the page's chunk takes over a second to load
  expect(new Set(years)).toEqual(new Set([2026]))
})

test('a year with no record shows an empty state', async () => {
  renderAt(clientWith(async () => ADMIN, { attendance: async () => ({ ...ATTENDANCE, records: [], summary: { held: 0, lowAttendance: 0, cancelled: 0, average: null, byWeekday: [] } }) }), '/attendance?year=2025')

  expect(await screen.findByText(/no training recorded in 2025/i)).toBeInTheDocument()
})
