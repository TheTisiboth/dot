import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test } from 'vitest'
import { ADMIN, CATALOG, OVERVIEW, PICK_UP_QUESTION, PLACE, PLAYER, POST_LINK, QUESTION_PAGE, STALL_QUESTION, dayIn, tournamentWith } from './fixtures'
import { clientWith, renderAt } from './render'

test('the overview shows the next training, the count against the players needed, and each dependency', async () => {
  renderAt(clientWith(async () => ADMIN))

  expect(await screen.findByText(PLACE.name)).toBeInTheDocument()
  expect(screen.getByText(/Summer season · Changed/)).toBeInTheDocument()
  expect(screen.getByText('5 of 8 players in')).toBeInTheDocument()
  expect(screen.getByText('3 more needed')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /Posted/ })).toHaveAttribute('href', POST_LINK)
  const ollama = screen.getAllByRole('listitem').find(({ textContent }) => textContent.includes('Ollama'))
  expect(ollama).toHaveTextContent('disconnected')
  expect(ollama).toHaveTextContent(/not working/)
  expect(screen.getByRole('link', { name: '1 change waiting for a review' })).toHaveAttribute('href', '/requests')
})

test('with enough players, the overview says so and asks for no more, and a check that ran is not shown as a message sent', async () => {
  const checks = { attendanceReminder: { state: 'fired', at: new Date(2027, 5, 9, 16, 30) } }
  renderAt(clientWith(async () => PLAYER, { overview: async () => ({ ...OVERVIEW, count: { count: 12, threshold: 8 }, checks }) }))

  expect(await screen.findByText(/^12 players in, enough/)).toBeInTheDocument()
  expect(screen.queryByText(/more needed/)).not.toBeInTheDocument()
  expect(screen.getByText(/Reminder to the team: checked .* only if/)).toBeInTheDocument()
  expect(screen.queryByText(/sent/)).not.toBeInTheDocument()
})

test('the overview links the last question asked, with its votes and when its answer goes out, or that it went out; nothing before the first poll', async () => {
  const latest = { questionId: 'pick_up', question: 'Who picks up the disc?', askedAt: new Date(2027, 5, 8, 19, 30), answered: false, votes: null }
  const answerDue = { questionId: 'pick_up', at: new Date(2027, 5, 8, 20, 30) }
  const { unmount } = renderAt(clientWith(async () => PLAYER, { overview: async () => ({ ...OVERVIEW, quiz: { ...OVERVIEW.quiz, answerDue, latest } }) }))
  expect(await screen.findByRole('link', { name: latest.question })).toHaveAttribute('href', QUESTION_PAGE)
  expect(screen.getByText(/Answer goes out/)).toBeInTheDocument()
  unmount()

  const view = renderAt(clientWith(async () => PLAYER, { overview: async () => ({ ...OVERVIEW, quiz: { ...OVERVIEW.quiz, latest: { ...latest, answered: true, votes: { voters: 21, correct: 13 } } } }) }))
  expect(await screen.findByText('13 of 21 right (62%) · Answer posted')).toBeInTheDocument()
  view.unmount()

  renderAt(clientWith(async () => PLAYER))
  expect(await screen.findByText(/outdoor question goes out/)).toBeInTheDocument()
  expect(screen.queryByText(/Last asked/)).not.toBeInTheDocument()
})

test('the overview counts the flagged questions in use and links to exactly those', async () => {
  renderAt(clientWith(async () => PLAYER))

  await userEvent.click(await screen.findByRole('link', { name: '1 flagged question' }))

  expect(await screen.findByRole('link', { name: STALL_QUESTION })).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: PICK_UP_QUESTION })).not.toBeInTheDocument()
  expect(screen.getByRole('combobox', { name: 'Status' })).toHaveTextContent(/flagged/i)
})

test('with nothing to review, the overview says so', async () => {
  const questions = CATALOG.questions.map(question => ({ ...question, flags: 0 }))
  renderAt(clientWith(async () => PLAYER, { quizRequests: async () => [], quizQuestions: async () => ({ ...CATALOG, questions }) }))

  expect(await screen.findByRole('link', { name: 'No changes waiting for a review' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'No flagged questions' })).toBeInTheDocument()
})

test('the overview says where to answer for the next training: with a link to the announcement; nothing before it is posted, once you gave 👍, or for a cancelled training', async () => {
  const announced = async (announcement: unknown, rest: object = {}) => {
    const { unmount } = renderAt(clientWith(async () => PLAYER, { overview: async () => ({ ...OVERVIEW, announcement, ...rest }) }))
    await screen.findByText(PLACE.name)
    const text = screen.queryByText(/^Coming\?/)
    unmount()
    return text
  }

  expect(await announced({ state: 'posted', link: POST_LINK })).toHaveAttribute('href', POST_LINK)
  expect(await announced({ state: 'due', at: new Date(2027, 5, 8, 19, 30) })).toBeNull()
  expect(await announced({ state: 'off' })).toBeNull()
  expect(await announced(OVERVIEW.announcement, { joined: true })).toBeNull()
  expect(await announced(OVERVIEW.announcement, { training: { ...OVERVIEW.training, state: 'cancelled' } })).toBeNull()
})

test('the overview counts the tournaments ahead waiting for your answer and links to them, or says none does', async () => {
  const past = tournamentWith({ id: 2, details: { startDate: dayIn(-3), endDate: dayIn(-2) } })
  const { unmount } = renderAt(clientWith(async () => PLAYER, { tournaments: async () => [past, tournamentWith()] }))
  expect(await screen.findByRole('link', { name: /^1 tournament/ })).toHaveAttribute('href', '/tournaments?answer=open')
  unmount()

  renderAt(clientWith(async () => PLAYER, { tournaments: async () => [past, tournamentWith({ status: 'cancelled' })] }))
  expect(await screen.findByText(/^None waits/)).toBeInTheDocument()
})
