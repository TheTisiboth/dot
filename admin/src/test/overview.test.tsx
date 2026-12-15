import { fireEvent, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { ADMIN, CATALOG, MISSING_PLAYERS, OVERVIEW, PICK_UP_QUESTION, PLACE, PLAYER, POST_LINK, QUESTION_PAGE, STALL_QUESTION } from './fixtures'
import { clientWith, renderAt } from './render'

test('the overview shows the next training, the count against the players needed, and each dependency', async () => {
  renderAt(clientWith(async () => ADMIN))

  expect(await screen.findByText(PLACE.name)).toBeInTheDocument()
  expect(screen.getByText(/Summer season · Time or place changed/)).toBeInTheDocument()
  expect(screen.getByText(MISSING_PLAYERS)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /Posted/ })).toHaveAttribute('href', POST_LINK)
  expect(screen.getByText(/MTProto.*not working/)).toHaveAttribute('title', 'disconnected')
  expect(screen.getByRole('link', { name: '1 change waiting for a review' })).toHaveAttribute('href', '/requests')
})

test('with enough players, the overview says so, and a check that ran is not shown as a message sent', async () => {
  const checks = { attendanceReminder: { state: 'fired', at: new Date(2027, 5, 9, 16, 30) } }
  renderAt(clientWith(async () => PLAYER, { overview: async () => ({ ...OVERVIEW, count: { count: 12, threshold: 8 }, checks }) }))

  expect(await screen.findByText('12 players in, enough (8 needed)')).toBeInTheDocument()
  expect(screen.getByText(/Reminder to the team: players counted/)).toBeInTheDocument()
  expect(screen.queryByText(/sent/)).not.toBeInTheDocument()
})

test('the overview links the last question asked, with its votes and when its answer goes out, or that it went out; nothing before the first poll', async () => {
  const latest = { questionId: 'pick_up', question: 'Who picks up the disc?', askedAt: new Date(2027, 5, 8, 19, 30), answered: false, votes: null }
  const answerDue = { questionId: 'pick_up', at: new Date(2027, 5, 8, 20, 30) }
  const { unmount } = renderAt(clientWith(async () => PLAYER, { overview: async () => ({ ...OVERVIEW, quiz: { ...OVERVIEW.quiz, answerDue, latest } }) }))
  expect(await screen.findByRole('link', { name: latest.question })).toHaveAttribute('href', QUESTION_PAGE)
  expect(screen.getByText(/Answer goes out/)).toBeInTheDocument()
  unmount()

  const answered = renderAt(clientWith(async () => PLAYER, { overview: async () => ({ ...OVERVIEW, quiz: { ...OVERVIEW.quiz, latest: { ...latest, answered: true, votes: { voters: 21, correct: 13 } } } }) }))
  expect(await screen.findByText('13 of 21 right (62%) · Answer posted')).toBeInTheDocument()
  answered.unmount()

  renderAt(clientWith(async () => PLAYER))
  expect(await screen.findByText(/outdoor question goes out/)).toBeInTheDocument()
  expect(screen.queryByText(/Last asked/)).not.toBeInTheDocument()
})

test('the overview counts the flagged questions in use and links to exactly those', async () => {
  renderAt(clientWith(async () => PLAYER))

  fireEvent.click(await screen.findByRole('link', { name: '1 flagged question' }))

  expect(await screen.findByRole('link', { name: STALL_QUESTION })).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: PICK_UP_QUESTION })).not.toBeInTheDocument()
  expect(screen.getByLabelText('Status')).toHaveValue('flagged')
})

test('with flagging off, the overview keeps the changes to review and says nothing of flags', async () => {
  renderAt(clientWith(async () => PLAYER, { quizQuestions: async () => ({ ...CATALOG, flagging: false }) }))

  expect(await screen.findByRole('link', { name: '1 change waiting for a review' })).toBeInTheDocument()
  expect(screen.queryByText(/flag/i)).not.toBeInTheDocument()
})

test('with nothing to review, the overview says so', async () => {
  const questions = CATALOG.questions.map(question => ({ ...question, flags: 0 }))
  renderAt(clientWith(async () => PLAYER, { quizRequests: async () => [], quizQuestions: async () => ({ ...CATALOG, questions }) }))

  expect(await screen.findByRole('link', { name: 'No changes waiting for a review' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'No flagged questions' })).toBeInTheDocument()
})
