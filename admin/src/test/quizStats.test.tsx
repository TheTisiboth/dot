import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { PLAYER, PROGRESS, STALL_QUESTION } from './fixtures'
import { clientWith, renderAt } from './render'

const QUIZ_STATS = '/stats?tab=quiz'
const renderProgress = (progress: Partial<typeof PROGRESS> = {}) =>
  renderAt(clientWith(async () => PLAYER, { quizProgress: async () => ({ ...PROGRESS, ...progress }) }), QUIZ_STATS)

afterEach(() => { vi.restoreAllMocks() })

test('the quiz tab opens from the stats, with the rate, how it moved, the levels asked, and the questions missed', async () => {
  renderAt(clientWith(async () => PLAYER), '/stats')
  await userEvent.click(within(await screen.findByRole('navigation', { name: 'Stats' })).getByRole('link', { name: 'Quiz' }))

  expect(await screen.findByText(/62% right over the last 10 quizzes/)).toBeInTheDocument()
  expect(screen.getByText(/Up from 55%/)).toBeInTheDocument()
  expect(within(screen.getByRole('region', { name: 'Right votes by level' })).getAllByRole('definition').map(level => /\d+%/.exec(level.textContent)?.[0])).toEqual(['50%', '25%'])
  const missed = within(screen.getByRole('region', { name: 'Most missed' }))
  expect(missed.getByRole('link', { name: STALL_QUESTION })).toHaveAttribute('href', '/quiz/stall_count')
  expect(missed.getByText('One count a second')).toBeInTheDocument()
  expect(missed.getByText('2 of 8 right (25%)')).toBeInTheDocument()
})

test('a rate that went down, or shows as the same, says so', async () => {
  const { unmount } = renderProgress({ previousRate: 0.7 })
  expect(await screen.findByText(/Down from 70%/)).toBeInTheDocument()
  unmount()

  renderProgress({ previousRate: 0.621 })
  expect(await screen.findByText(/Same as/)).toBeInTheDocument()
})

test('with too few quizzes for a trend, it says how many are missing; without any vote, only that', async () => {
  const { unmount } = renderProgress({ recent: { rate: 0.5, quizzes: 1 }, previousRate: null, missingForTrend: 4 })
  expect(await screen.findByText(/50% right over the last quiz$/)).toBeInTheDocument()
  expect(screen.getByText(/starts in 4 quizzes/)).toBeInTheDocument()
  expect(screen.queryByText(/over the quizzes before/)).not.toBeInTheDocument()
  unmount()

  renderProgress({ quizzes: [], recent: null, previousRate: null, missingForTrend: 5, byDifficulty: [], missed: [] })
  expect(await screen.findByText(/No votes yet/)).toBeInTheDocument()
  expect(screen.queryByRole('img', { name: /trend/ })).not.toBeInTheDocument()
})

test('the charts draw a dot and a bar per quiz', async () => {
  // jsdom has no layout: without a size the chart is not drawn
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(800)
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(320)
  const { container } = renderProgress()

  await waitFor(() => { expect(container.querySelectorAll('.recharts-scatter-symbol')).toHaveLength(2) })
  expect(container.querySelectorAll('.recharts-bar-rectangle')).toHaveLength(2)
})
