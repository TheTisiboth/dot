import { ORPCError } from '@orpc/client'
import { RouterProvider, createMemoryHistory } from '@tanstack/react-router'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { expect, test } from 'vitest'
import { type ApiClient, orpcFor } from './orpc'
import { createAppRouter } from './router'

type Me = Awaited<ReturnType<ApiClient['me']>>
type Overview = Awaited<ReturnType<ApiClient['overview']>>
type Trainings = Awaited<ReturnType<ApiClient['trainings']>>
type TrainingSettings = Awaited<ReturnType<ApiClient['trainingSettings']>>
type BotSettings = Awaited<ReturnType<ApiClient['botSettings']>>
type AttendanceYear = Awaited<ReturnType<ApiClient['attendance']>>
type Catalog = Awaited<ReturnType<ApiClient['quizQuestions']>>
type Question = Awaited<ReturnType<ApiClient['quizQuestion']>>
type Draft = Awaited<ReturnType<ApiClient['quizDraft']>>
type Requests = Awaited<ReturnType<ApiClient['quizRequests']>>

// The library boundary: the stand-in implements only the procedures the pages call
const clientWith = (me: () => Promise<Me>, procedures: Partial<Record<keyof ApiClient, unknown>> = {}) =>
  ({ me, overview: async () => OVERVIEW, trainings: async () => TRAININGS, trainingSettings: async () => TRAINING_SETTINGS, botSettings: async () => BOT_SETTINGS, updateTrainingSettings: async () => TRAINING_SETTINGS, updateBotSettings: async () => BOT_SETTINGS, attendance: async () => ATTENDANCE, quizQuestions: async () => CATALOG, quizQuestion: async () => QUESTION, quizDraft: async () => DRAFT, quizRequests: async () => REQUESTS, submitQuizChange: async () => ({ applied: true }), ...procedures }) as unknown as ApiClient

const renderAt = (client: ApiClient, path = '/') =>
  render(<RouterProvider router={createAppRouter(orpcFor(client), createMemoryHistory({ initialEntries: [path] }))} />)

const PLAYER: Me = { telegramId: '3', name: 'Kim', role: 'user', permissions: ['usePanel'] }
const TRAINER: Me = { telegramId: '1', name: 'Sam', role: 'trainer', permissions: [...PLAYER.permissions, 'manageTrainings', 'editTrainingSettings', 'reviewQuizChanges'] }
const ADMIN: Me = { telegramId: '2', name: 'Alex', role: 'admin', permissions: [...TRAINER.permissions, 'editBotSettings', 'seeBotHealth'] }
const PLACE = { name: 'Beach Courts' }
const POST_LINK = 'https://t.me/c/1234/42'
const TRAININGS_PAGE = '/trainings'
const MISSING_PLAYERS = '5 players in, 3 more needed (of 8)'
const BOT_TAB = 'Messages and quiz'
const REQUESTS_PAGE = 'Quiz requests'
const QUESTION_PAGE = '/quiz/pick_up'
const OVERVIEW: Overview = {
  training: { scheduledAt: new Date(2027, 5, 9, 19, 0), startsAt: new Date(2027, 5, 9, 19, 30), location: PLACE, season: 'summer', state: 'moved' },
  announcement: { state: 'posted', link: POST_LINK },
  count: { count: 5, threshold: 8 },
  checks: { attendanceReminder: { state: 'armed', at: new Date(2027, 5, 9, 16, 30) } },
  quiz: { enabled: true, mode: 'outdoor', answerDue: null },
  bot: { health: { telegram: { status: 'ok' }, mtproto: { status: 'down', error: 'disconnected' } }, version: '9.9.9', startedAt: new Date(2027, 5, 1) }
}
const NEXT = new Date(2027, 5, 9, 19, 0)
const SEASON = { startDate: { month: 4, day: 1 }, location: PLACE, practices: [{ day: 3, time: { hour: 19, minute: 30 } }], minAttendance: 8, keyRequestEnabled: false, throwingMinutesBefore: 15 }
const ATTENDANCE: AttendanceYear = {
  years: [2026, 2027],
  records: [
    { trainingAt: new Date(2026, 5, 3, 19, 30), season: 'summer', location: PLACE.name, thumbsUp: 9, needed: 8, outcome: 'held' },
    { trainingAt: new Date(2026, 5, 7, 19, 0), season: 'summer', location: PLACE.name, thumbsUp: 0, needed: 8, outcome: 'cancelled' }
  ],
  summary: { held: 1, lowAttendance: 0, cancelled: 1, average: 9, byWeekday: [{ weekday: 3, trainings: 1, average: 9 }] }
}
const PICK_UP_QUESTION = 'Who picks up the disc?'
const STALL_QUESTION = 'How fast is a stall count?'
const SIGNAL_QUESTION = 'What does this signal mean?'
const OLD_QUESTION = 'What did the old rule say?'
const CATALOG: Catalog = {
  questions: [
    { id: 'pick_up', difficulty: 'easy', modes: ['outdoor', 'indoor'], signal: false, ref: '9.1', question: PICK_UP_QUESTION, archived: false, version: 3, asked: 3, lastAskedAt: new Date(2027, 4, 5) },
    { id: 'stall_count', difficulty: 'hard', modes: ['outdoor'], signal: false, ref: null, question: STALL_QUESTION, archived: false, version: 1, asked: 0, lastAskedAt: null },
    { id: 'foul_signal', difficulty: 'medium', modes: ['outdoor', 'indoor'], signal: true, ref: null, question: SIGNAL_QUESTION, archived: false, version: 1, asked: 1, lastAskedAt: new Date(2027, 4, 1) },
    { id: 'old_rule', difficulty: 'easy', modes: ['outdoor'], signal: false, ref: null, question: OLD_QUESTION, archived: true, version: 2, asked: 4, lastAskedAt: new Date(2026, 4, 1) }
  ]
}
const RIGHT_OPTION = 'Any offensive player'
const RIGHT_LABEL = 'Right option'
const WRONG_OPTION = 'The marker'
const REJECTED_ROW = 'Rejected: Still asked'
const QUESTION: Question = {
  id: 'pick_up', difficulty: 'easy', modes: ['outdoor'], signal: false, intro: null, poll: '🟢 Easy · 🌳 Outdoor\n\nWho picks up the disc?',
  options: [RIGHT_OPTION, WRONG_OPTION], correctOptionId: 0, answerHtml: `<b>Answer</b>\n<tg-spoiler>✅ ${RIGHT_OPTION}</tg-spoiler>`,
  image: null, answerImage: null, askedAt: [new Date(2027, 4, 5, 18, 0)]
}
const DRAFT_QUESTION = {
  id: 'pick_up', difficulty: 'easy' as const, modes: ['outdoor' as const], question: PICK_UP_QUESTION, answer: RIGHT_OPTION, wrong: [WRONG_OPTION],
  source: { title: 'WFDF Rules', url: 'https://rules.wfdf.org' }, signal: false
}
const DRAFT: Draft = { ...DRAFT_QUESTION, archived: false, version: 3 }
const EFFECT = { stale: false, changes: [{ field: 'Wrong options', removed: [WRONG_OPTION], added: ['The thrower'] }] }
const REQUESTS: Requests = [
  { id: 7, kind: 'update', questionId: 'pick_up', question: PICK_UP_QUESTION, answer: RIGHT_OPTION, effect: EFFECT, requester: 'Alex', status: 'pending', reason: null, createdAt: new Date(2027, 4, 2), reviewedAt: null },
  { id: 6, kind: 'archive', questionId: 'stall_count', question: STALL_QUESTION, answer: null, effect: null, requester: 'Alex', status: 'rejected', reason: 'Still asked', createdAt: new Date(2027, 4, 1), reviewedAt: new Date(2027, 4, 1) }
]
const TRAINING_SETTINGS: TrainingSettings = {
  attendance: { reminderHoursBefore: 3, cancelHoursBefore: 1 },
  seasons: { winter: { ...SEASON, startDate: { month: 10, day: 1 } }, summer: SEASON }
}
const BOT_SETTINGS: BotSettings = { enableTrainerMessages: true, llmEnabled: false, rulesQuiz: { enabled: true, answerDelayMinutes: 60, signalsEveryOther: false } }
const TRAININGS: Trainings = [
  { scheduledAt: NEXT, startsAt: NEXT, location: PLACE, season: 'summer', state: 'regular', announced: { link: POST_LINK, count: 5, threshold: 8 } },
  { scheduledAt: new Date(2027, 5, 13, 19, 0), startsAt: new Date(2027, 5, 13, 19, 0), location: PLACE, season: 'summer', state: 'cancelled', announced: null }
]

test('signed out, the panel offers the Telegram login', async () => {
  renderAt(clientWith(async () => { throw new ORPCError('UNAUTHORIZED') }))

  expect(await screen.findByRole('link', { name: /log in with telegram/i })).toHaveAttribute('href', '/auth/login')
})

test('signed in, the layout shows the admin and their role, and a logout', async () => {
  renderAt(clientWith(async () => ADMIN))

  expect(await screen.findByText(/Alex · admin/)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /log out/i })).toHaveAttribute('href', '/auth/logout')
})

test('the header shows the profile photo when Telegram shares one', async () => {
  const picture = 'https://cdn.example/alex.jpg'
  const { container } = renderAt(clientWith(async () => ({ ...ADMIN, picture })))

  await screen.findByText(/Alex · admin/)
  expect(container.querySelector('header img')).toHaveAttribute('src', picture)
})

test('someone in none of the chats is told so, with no page behind', async () => {
  renderAt(clientWith(async () => { throw new ORPCError('FORBIDDEN') }))

  expect(await screen.findByText(/only members of the team chat/i)).toBeInTheDocument()
  expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
})

test('the menu holds the pages the role opens, and the health card is for admins', async () => {
  const menuOf = async (me: Me) => {
    const { unmount } = renderAt(clientWith(async () => me, { overview: async () => ({ ...OVERVIEW, bot: me.permissions.includes('seeBotHealth') ? OVERVIEW.bot : null }) }))
    await screen.findByText(PLACE.name)
    const links = within(screen.getByRole('navigation')).getAllByRole('link').map(link => link.textContent)
    const health = screen.queryByText('Bot health') !== null
    unmount()
    return { links, health }
  }

  expect(await menuOf(PLAYER)).toEqual({ links: ['Overview', 'Attendance', 'Quiz', REQUESTS_PAGE], health: false })
  expect(await menuOf(TRAINER)).toEqual({ links: ['Overview', 'Trainings', 'Attendance', 'Quiz', REQUESTS_PAGE, 'Settings'], health: false })
  expect(await menuOf(ADMIN)).toEqual({ links: ['Overview', 'Trainings', 'Attendance', 'Quiz', REQUESTS_PAGE, 'Settings'], health: true })
})

test('a page the role does not open says so inside the layout, with a way back', async () => {
  renderAt(clientWith(async () => PLAYER, { trainings: async () => { throw new ORPCError('FORBIDDEN') } }), TRAININGS_PAGE)

  expect(await screen.findByText(/do not have access to this page/i)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /back to the overview/i })).toHaveAttribute('href', '/')
  expect(screen.getByText(/Kim · user/)).toBeInTheDocument()
})

test('an unknown deep link shows the not found page inside the layout', async () => {
  renderAt(clientWith(async () => ADMIN), '/nowhere')

  expect(await screen.findByText(/page not found/i)).toBeInTheDocument()
  expect(screen.getByText(/Alex · admin/)).toBeInTheDocument()
})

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

test('the trainings page lists each training with its status and count, and offers what applies to it', async () => {
  renderAt(clientWith(async () => ADMIN), TRAININGS_PAGE)

  expect(await screen.findByRole('link', { name: MISSING_PLAYERS })).toHaveAttribute('href', POST_LINK)
  expect(screen.getByText('Cancelled')).toBeInTheDocument()
  expect(screen.getAllByRole('button', { name: 'Back to the schedule' })).toHaveLength(1)
})

test('a cancel asks for confirmation first, then calls the API once with the training', async () => {
  const calls: unknown[] = []
  renderAt(clientWith(async () => ADMIN, { cancelTraining: async (input: unknown) => { calls.push(input); return { training: TRAININGS[0], teamTold: true } } }), TRAININGS_PAGE)

  fireEvent.click((await screen.findAllByRole('button', { name: 'Cancel training' }))[0] as HTMLElement)
  expect(calls).toHaveLength(0)
  fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))

  await waitFor(() => { expect(screen.queryByRole('button', { name: 'Confirm' })).not.toBeInTheDocument() })
  expect(calls).toEqual([{ scheduledAt: NEXT }])
})

test('a refused move shows what is wrong and keeps the form open', async () => {
  const refusal = new ORPCError('BAD_REQUEST', { message: 'Input validation failed', data: { issues: [{ message: 'Give a new time, a new place, or both' }] } })
  renderAt(clientWith(async () => ADMIN, { moveTraining: async () => { throw refusal } }), TRAININGS_PAGE)

  fireEvent.click((await screen.findAllByRole('button', { name: 'Change time or place' }))[0] as HTMLElement)
  fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(/new time, a new place/)
  expect(screen.getByRole('button', { name: 'Confirm' })).toBeInTheDocument()
})

test('an invalid setting is refused in the form, with the schema message, before any call', async () => {
  const calls: unknown[] = []
  renderAt(clientWith(async () => TRAINER, { updateTrainingSettings: async (input: unknown) => { calls.push(input); return input } }), '/settings')

  fireEvent.change(await screen.findByLabelText(/alert the trainers/i), { target: { value: '5' } })

  expect(await screen.findByRole('alert')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
  expect(calls).toHaveLength(0)
})

test('a valid save sends the training settings with the change, and nothing of the bot\'s', async () => {
  const calls: unknown[] = []
  renderAt(clientWith(async () => TRAINER, { updateTrainingSettings: async (input: unknown) => { calls.push(input); return input } }), '/settings')

  fireEvent.change(await screen.findByLabelText(/remind the team/i), { target: { value: '4' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))

  expect(await screen.findByRole('status')).toBeInTheDocument()
  expect(calls).toEqual([{ ...TRAINING_SETTINGS, attendance: { ...TRAINING_SETTINGS.attendance, reminderHoursBefore: 4 } }])
})

const WINTER_SETTINGS = '/settings?tab=winter'

test('a season start is picked by month and day, without a year nor a 29 February', async () => {
  const calls: TrainingSettings[] = []
  renderAt(clientWith(async () => TRAINER, { updateTrainingSettings: async (input: TrainingSettings) => { calls.push(input); return input } }), WINTER_SETTINGS)

  fireEvent.click(await screen.findByRole('button', { description: /starts every year on/i }))
  const calendar = within(await screen.findByRole('dialog'))
  fireEvent.change(calendar.getByRole('combobox'), { target: { value: '1' } })
  expect(calendar.queryByText(/20\d\d/)).not.toBeInTheDocument()
  expect(calendar.queryByRole('button', { name: '29 February' })).not.toBeInTheDocument()
  fireEvent.click(calendar.getByRole('button', { name: '28 February' }))

  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  expect(await screen.findByRole('status')).toBeInTheDocument()
  expect(calls.map(({ seasons }) => seasons.winter.startDate)).toEqual([{ month: 2, day: 28 }])
})

test('a blank number is refused in plain words', async () => {
  renderAt(clientWith(async () => TRAINER), WINTER_SETTINGS)

  fireEvent.change(await screen.findByLabelText(/players needed/i), { target: { value: '' } })

  expect(await screen.findByRole('alert')).toHaveTextContent('must be a number')
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
})

test('an admin has the bot\'s settings in their own tab; a trainer has no such tab', async () => {
  const calls: unknown[] = []
  const { unmount } = renderAt(clientWith(async () => TRAINER), '/settings')
  await screen.findByRole('link', { name: 'Winter season' })
  expect(screen.queryByRole('link', { name: BOT_TAB })).not.toBeInTheDocument()
  unmount()

  renderAt(clientWith(async () => ADMIN, { updateBotSettings: async (input: unknown) => { calls.push(input); return input } }), '/settings')
  fireEvent.click(await screen.findByRole('link', { name: BOT_TAB }))
  fireEvent.click(await screen.findByLabelText(/let AI write/i))
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))

  expect(await screen.findByRole('status')).toBeInTheDocument()
  expect(calls).toEqual([{ ...BOT_SETTINGS, llmEnabled: true }])
})

test('the attendance page reads the year from the URL and shows its summary', async () => {
  const years: unknown[] = []
  renderAt(clientWith(async () => ADMIN, { attendance: async (input: unknown) => { years.push(input); return ATTENDANCE } }), '/attendance?year=2026')

  expect(await screen.findByText('Cancelled: 1')).toBeInTheDocument()
  expect(screen.getByText(/Wednesday: 9\.0 players on average \(1 training\)/)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: '2027' })).toHaveAttribute('href', '/attendance?year=2027')
  expect(years).toEqual([{ year: 2026 }])
})

test('a year with no record shows an empty state', async () => {
  renderAt(clientWith(async () => ADMIN, { attendance: async () => ({ ...ATTENDANCE, records: [], summary: { held: 0, lowAttendance: 0, cancelled: 0, average: null, byWeekday: [] } }) }), '/attendance?year=2025')

  expect(await screen.findByText(/no training recorded in 2025/i)).toBeInTheDocument()
})

test('the quiz table applies the filters in the URL', async () => {
  renderAt(clientWith(async () => ADMIN), '/quiz?difficulty=hard')

  expect(await screen.findByRole('link', { name: STALL_QUESTION })).toBeInTheDocument()
  expect(screen.getByRole('cell', { name: 'stall_count' })).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: PICK_UP_QUESTION })).not.toBeInTheDocument()
})

const shownQuestions = () => screen.getAllByRole('link').map(link => link.textContent).filter(text => CATALOG.questions.some(({ question }) => question === text))

test('the quiz table sorts by the column in the URL, and its header says so', async () => {
  renderAt(clientWith(async () => ADMIN), '/quiz?sort=asked&desc=true')

  expect(await screen.findByRole('columnheader', { name: 'Times asked' })).toHaveAttribute('aria-sort', 'descending')
  expect(screen.getByRole('columnheader', { name: 'Level' })).not.toHaveAttribute('aria-sort')
  expect(shownQuestions()).toEqual([PICK_UP_QUESTION, SIGNAL_QUESTION, STALL_QUESTION])
})

test('a click on a header sorts by it, the next one the other way round', async () => {
  renderAt(clientWith(async () => ADMIN), '/quiz')
  const header = async () => await screen.findByRole('columnheader', { name: 'Question' })

  fireEvent.click(within(await header()).getByRole('button'))
  await waitFor(async () => { expect(await header()).toHaveAttribute('aria-sort', 'ascending') })
  expect(shownQuestions()).toEqual([STALL_QUESTION, SIGNAL_QUESTION, PICK_UP_QUESTION])

  fireEvent.click(within(await header()).getByRole('button'))
  await waitFor(async () => { expect(await header()).toHaveAttribute('aria-sort', 'descending') })
  expect(shownQuestions()).toEqual([PICK_UP_QUESTION, SIGNAL_QUESTION, STALL_QUESTION])
})

test('a long table is paged, and a page or a sort the table does not have still shows rows', async () => {
  const [question] = CATALOG.questions
  const questions = Array.from({ length: 30 }, (_, index) => ({ ...question, id: `q_${index}`, question: `Question ${index}` }))
  const quizQuestions = async () => ({ ...CATALOG, questions })
  const { unmount } = renderAt(clientWith(async () => ADMIN, { quizQuestions }), '/quiz')

  expect(await screen.findByText('1–25 of 30 questions')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled()
  fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
  expect(await screen.findByText('26–30 of 30 questions')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled()
  unmount()

  renderAt(clientWith(async () => ADMIN, { quizQuestions }), '/quiz?page=9&sort=nope')
  expect(await screen.findByText('26–30 of 30 questions')).toBeInTheDocument()
})

test('archived questions are listed only once asked for, to unarchive rather than archive', async () => {
  renderAt(clientWith(async () => ADMIN), '/quiz')

  expect(await screen.findByRole('link', { name: PICK_UP_QUESTION })).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: OLD_QUESTION })).not.toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'archived' } })

  expect(await screen.findByRole('link', { name: OLD_QUESTION })).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: PICK_UP_QUESTION })).not.toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Edit' })).toHaveAttribute('href', '/quiz/edit/old_rule')
  expect(screen.queryByRole('button', { name: 'Archive' })).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Unarchive' })).toBeInTheDocument()
})

test('unarchiving from the question page asks first, then offers to archive again', async () => {
  const changes: unknown[] = []
  let archived = true
  renderAt(clientWith(async () => ADMIN, {
    quizDraft: async () => ({ ...DRAFT, archived }),
    submitQuizChange: async (input: unknown) => { changes.push(input); archived = false; return { applied: 'pick_up' } }
  }), QUESTION_PAGE)

  fireEvent.click(await screen.findByRole('button', { name: 'Unarchive' }))
  expect(changes).toHaveLength(0)
  fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))

  expect(await screen.findByRole('button', { name: 'Archive' })).toBeInTheDocument()
  expect(changes).toEqual([{ kind: 'unarchive', id: 'pick_up', baseVersion: 3 }])
})

test('archiving from the quiz table asks first, then sends the version the table shows', async () => {
  const changes: unknown[] = []
  renderAt(clientWith(async () => PLAYER, { submitQuizChange: async (input: unknown) => { changes.push(input); return { requested: 8 } } }), '/quiz?q=pick_up')

  fireEvent.click(await screen.findByRole('button', { name: 'Archive' }))
  expect(changes).toHaveLength(0)
  fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))

  expect(await screen.findByRole('status')).toHaveTextContent(/request 8/)
  expect(changes).toEqual([{ kind: 'archive', id: 'pick_up', baseVersion: 3 }])
})

test('a question shows its poll with the right option, the bot\'s answer and its history', async () => {
  renderAt(clientWith(async () => ADMIN), QUESTION_PAGE)

  expect(await screen.findByText('✓ Any offensive player')).toBeInTheDocument()
  expect(screen.getByRole('region', { name: 'Answer' })).toHaveTextContent(RIGHT_OPTION)
  expect(screen.getByText('Asked once')).toBeInTheDocument()
})

test('an unknown question id says so inside the layout', async () => {
  renderAt(clientWith(async () => ADMIN, { quizQuestion: async () => { throw new ORPCError('NOT_FOUND') } }), '/quiz/nope')

  expect(await screen.findByText(/no question with this id/i)).toBeInTheDocument()
  expect(screen.getByText(/Alex · admin/)).toBeInTheDocument()
})

test('a trainer approves a waiting request from the requests page', async () => {
  const reviews: unknown[] = []
  renderAt(clientWith(async () => TRAINER, { reviewQuizRequest: async (input: unknown) => { reviews.push(input); return { status: 'approved' } } }), '/requests')

  fireEvent.click(await screen.findByRole('button', { name: 'Approve' }))

  await screen.findByRole('button', { name: 'Approve' })
  expect(reviews).toEqual([{ id: 7, decision: 'approve' }])
  expect(screen.getByText(REJECTED_ROW)).toBeInTheDocument()
})

test('a waiting request shows what it removes and adds, field by field', async () => {
  renderAt(clientWith(async () => PLAYER), '/requests')

  expect(await screen.findByText('Wrong options')).toBeInTheDocument()
  expect(screen.getByText(WRONG_OPTION).tagName).toBe('DEL')
  expect(screen.getByText('The thrower').tagName).toBe('INS')
})

test('a request on a question edited since says so, and can only be rejected', async () => {
  const [waiting] = REQUESTS
  renderAt(clientWith(async () => TRAINER, { quizRequests: async () => [{ ...waiting, effect: { stale: true, changes: [] } }], reviewQuizRequest: async () => ({ status: 'rejected' }) }), '/requests')

  expect(await screen.findByText(/edited after the request/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Reject' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument()
})

test('a user sees their requests and the reasons, with nothing to review', async () => {
  renderAt(clientWith(async () => PLAYER), '/requests')

  expect(await screen.findByText(REJECTED_ROW)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument()
})

test('a user\'s edit is sent with the version it was made on, and goes to review', async () => {
  const changes: unknown[] = []
  renderAt(clientWith(async () => PLAYER, { submitQuizChange: async (input: unknown) => { changes.push(input); return { requested: 8 } } }), '/quiz/edit/pick_up')

  fireEvent.change(await screen.findByLabelText(RIGHT_LABEL), { target: { value: 'Any player of the offence' } })
  fireEvent.click(screen.getByRole('button', { name: 'Send for review' }))

  expect(await screen.findByText(REJECTED_ROW)).toBeInTheDocument()
  expect(changes).toEqual([{ kind: 'update', question: { ...DRAFT_QUESTION, answer: 'Any player of the offence' }, baseVersion: 3 }])
})

// A field's error sits in its label, after the label's own text
const fill = async (label: RegExp, value: string) => { fireEvent.change(await screen.findByLabelText(label), { target: { value } }) }
const fillNewQuestion = async () => {
  await fill(/^Question/, 'How many players of a team are on the field?')
  await fill(/^Right option/, 'Seven')
  await fill(/^Wrong option 1/, 'Six')
  await fill(/^Source(?! link)/, 'WFDF rules')
  await fill(/^Source link/, 'https://rules.wfdf.sport')
}

test('a user proposes a new question from the quiz page, asked for no id, then lands on their requests', async () => {
  const changes: Array<{ kind: string; question: object }> = []
  renderAt(clientWith(async () => PLAYER, { submitQuizChange: async (input: typeof changes[number]) => { changes.push(input); return { requested: 8 } } }), '/quiz')

  fireEvent.click(await screen.findByRole('link', { name: 'New question' }))
  await fillNewQuestion()
  fireEvent.click(screen.getByRole('button', { name: 'Send for review' }))

  expect(await screen.findByText(REJECTED_ROW)).toBeInTheDocument()
  expect(changes.map(({ kind, question }) => [kind, 'id' in question])).toEqual([['create', false]])
})

test('a trainer\'s new question opens under the id the server gave it', async () => {
  const opened: unknown[] = []
  renderAt(clientWith(async () => TRAINER, { submitQuizChange: async () => ({ applied: 'q_new' }), quizQuestion: async (input: unknown) => { opened.push(input); return { ...QUESTION, id: 'q_new' } } }), '/quiz/new')

  await fillNewQuestion()
  fireEvent.click(screen.getByRole('button', { name: 'Create' }))

  expect(await screen.findByText('q_new')).toBeInTheDocument()
  expect(opened).toEqual([{ id: 'q_new' }])
})

test('an option past the poll limit is refused in the form, before any call', async () => {
  const changes: unknown[] = []
  renderAt(clientWith(async () => ADMIN, { submitQuizChange: async (input: unknown) => { changes.push(input); return { requested: 8 } } }), '/quiz/edit/pick_up')

  fireEvent.change(await screen.findByLabelText(RIGHT_LABEL), { target: { value: 'x'.repeat(101) } })

  expect(await screen.findByRole('alert')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
  expect(changes).toHaveLength(0)
})
