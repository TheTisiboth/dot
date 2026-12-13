import { screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { ADMIN, MISSING_PLAYERS, OVERVIEW, PLACE, PLAYER, POST_LINK, QUESTION_PAGE } from './fixtures'
import { clientWith, renderAt } from './render'

test('the overview shows the next training, the count against the players needed, and each dependency', async () => {
  renderAt(clientWith(async () => ADMIN))

  expect(await screen.findByText(PLACE.name)).toBeInTheDocument()
  expect(screen.getByText(/Summer season · Time or place changed/)).toBeInTheDocument()
  expect(screen.getByText(MISSING_PLAYERS)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /Posted/ })).toHaveAttribute('href', POST_LINK)
  expect(screen.getByText(/MTProto.*not working/)).toHaveAttribute('title', 'disconnected')
  expect(screen.getByRole('link', { name: '1 waiting for a review' })).toHaveAttribute('href', '/requests')
})

test('with enough players, the overview says so, and a check that ran is not shown as a message sent', async () => {
  const checks = { attendanceReminder: { state: 'fired', at: new Date(2027, 5, 9, 16, 30) } }
  renderAt(clientWith(async () => PLAYER, { overview: async () => ({ ...OVERVIEW, count: { count: 12, threshold: 8 }, checks }) }))

  expect(await screen.findByText('12 players in, enough (8 needed)')).toBeInTheDocument()
  expect(screen.getByText(/Reminder to the team: players counted/)).toBeInTheDocument()
  expect(screen.queryByText(/sent/)).not.toBeInTheDocument()
})

test('the overview links the question whose answer is to come, and says nothing without one', async () => {
  const at = new Date(2027, 5, 8, 20, 30)
  const { unmount } = renderAt(clientWith(async () => PLAYER, { overview: async () => ({ ...OVERVIEW, quiz: { enabled: true, mode: 'outdoor', answerDue: { questionId: 'pick_up', at } } }) }))
  expect(await screen.findByRole('link', { name: 'the last question' })).toHaveAttribute('href', QUESTION_PAGE)
  unmount()

  renderAt(clientWith(async () => PLAYER))
  expect(await screen.findByText(/outdoor question goes out/)).toBeInTheDocument()
  expect(screen.queryByText(/Answer to/)).not.toBeInTheDocument()
})
