import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test } from 'vitest'
import { PLACE, PLAYER, dayIn, tournamentWith } from './fixtures'
import { clientWith, renderAt } from './render'

const JUNE = '/calendar?month=2027-06'
const CUP = 'Summer Cup'

const tournamentOn = (id: number, name: string, startDate: string, endDate: string) => tournamentWith({ id, details: { name, startDate, endDate } })
/** The days that show `text`, by their number. */
const daysWith = (text: string) => screen.getAllByRole('listitem').flatMap((day, index) => within(day).queryByText(text) ? [index + 1] : [])

test('a month shows each training on its day with its time and place, or title, the cancelled ones as such, with why', async () => {
  const monthTrainings = async () => [
    { startsAt: new Date(2027, 5, 9, 19, 30), location: PLACE, cancelled: false },
    { startsAt: new Date(2027, 5, 16, 19, 30), location: PLACE, cancelled: false, title: 'Testspiel' },
    { startsAt: new Date(2027, 5, 13, 18, 0), location: { name: 'Lake', url: 'https://maps.example/lake' }, cancelled: true, cancelReason: 'Test game' }
  ]
  renderAt(clientWith(async () => PLAYER, { monthTrainings, tournaments: async () => [] }), JUNE)

  expect(await screen.findByRole('heading', { name: 'June 2027' })).toBeInTheDocument()
  expect(screen.getAllByRole('listitem')).toHaveLength(30)
  expect(daysWith('19:30 Training')).toEqual([9])
  expect(daysWith('18:00 Training')).toEqual([13])
  expect(daysWith('19:30 Testspiel')).toEqual([16])
  expect(daysWith('Cancelled')).toEqual([13])
  expect(daysWith('Test game')).toEqual([13])
  expect(screen.getByRole('link', { name: 'Lake' })).toHaveAttribute('href', 'https://maps.example/lake')
})

test('a tournament shows on all its days, across months too, and leads to its page; one the team does not play is left out', async () => {
  const tournaments = async () => [
    tournamentOn(1, CUP, '2027-06-12', '2027-06-13'),
    tournamentOn(2, 'Long one', '2027-05-30', '2027-06-01'),
    { ...tournamentOn(3, 'Refused', '2027-06-19', '2027-06-20'), status: 'notAccepted' as const },
    { ...tournamentOn(4, 'Called off', '2027-06-19', '2027-06-20'), status: 'cancelled' as const }
  ]
  renderAt(clientWith(async () => PLAYER, { tournaments }), JUNE)

  const [link] = await screen.findAllByRole('link', { name: new RegExp(CUP) })
  expect(link).toHaveAttribute('href', '/tournaments/1')
  expect(daysWith(CUP)).toEqual([12, 13])
  expect(daysWith('Long one')).toEqual([1])
  expect(screen.queryByText('Refused')).not.toBeInTheDocument()
  expect(screen.queryByText('Called off')).not.toBeInTheDocument()
})

test('a tournament shows my answer, a different one for each, and nothing until I answer', async () => {
  const day = '2027-06-15'
  const answering = (id: number, name: string, availability?: 'in' | 'maybe' | 'out') => tournamentWith({
    id, details: { name, startDate: day, endDate: day },
    players: availability ? [{ id: 9, name: PLAYER.name, availability, matching: 'fmp', note: null, addedBy: null, captain: false, mine: true }] : []
  })
  const tournaments = async () => [answering(1, 'Going', 'in'), answering(2, 'Unsure', 'maybe'), answering(3, 'Skipping', 'out'), answering(4, 'Unanswered')]
  renderAt(clientWith(async () => PLAYER, { tournaments }), JUNE)

  const answerIn = (name: string) => within(screen.getAllByRole('link', { name: new RegExp(name) })[0]!).queryByRole('img')?.getAttribute('aria-label')
  await screen.findAllByRole('link', { name: /Going/ })
  const answers = ['Going', 'Unsure', 'Skipping'].map(answerIn)
  expect(new Set(answers).size).toBe(3)
  expect(answers).not.toContain(undefined)
  expect(answerIn('Unanswered')).toBeUndefined()
})

test('the arrows go to the month before and after, over new year too, each asked of the API', async () => {
  const asked: unknown[] = []
  const monthTrainings = async (input: unknown) => { asked.push(input); return [] }
  renderAt(clientWith(async () => PLAYER, { monthTrainings, tournaments: async () => [] }), '/calendar?month=2026-12')

  expect(await screen.findByText(/No training and no tournament/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('link', { name: 'Next month' }))
  expect(await screen.findByRole('heading', { name: 'January 2027' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('link', { name: 'Previous month' }))
  expect(await screen.findByRole('heading', { name: 'December 2026' })).toBeInTheDocument()
  expect(asked).toContainEqual({ month: '2027-01' })
})

test('without a month, or with one that does not exist, the calendar opens on this month, today marked', async () => {
  for (const path of ['/calendar', '/calendar?month=2027-13']) {
    const { unmount } = renderAt(clientWith(async () => PLAYER, { tournaments: async () => [tournamentOn(1, CUP, dayIn(0), dayIn(0))] }), path)

    await screen.findByText(CUP)
    expect(screen.getAllByRole('listitem').find(day => within(day).queryByRole('paragraph', { current: 'date' }))).toHaveTextContent(CUP)
    expect(screen.queryByRole('link', { name: 'This month' })).not.toBeInTheDocument()
    unmount()
  }
})

test('the page links to the shared calendar once its public link is set', async () => {
  const link = 'https://cloud.example/apps/calendar/p/abc'
  const { unmount } = renderAt(clientWith(async () => PLAYER, { sharedCalendarLink: async () => link }), JUNE)
  expect(await screen.findByRole('link', { name: 'Shared calendar' })).toHaveAttribute('href', link)
  unmount()

  renderAt(clientWith(async () => PLAYER), JUNE)
  expect(await screen.findByRole('heading', { name: 'June 2027' })).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'Shared calendar' })).not.toBeInTheDocument()
})
