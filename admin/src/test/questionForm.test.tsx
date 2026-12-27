import { ORPCError } from '@orpc/client'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { ADMIN, DRAFT, DRAFT_QUESTION, PLAYER, QUESTION, QUESTION_PAGE, REJECTED_REASON, RIGHT_LABEL, RIGHT_OPTION, TRAINER } from './fixtures'
import { clientWith, enter, renderAt } from './render'

const EDIT_PAGE = '/quiz/edit/pick_up'

afterEach(() => { vi.useRealTimers() })

test('a user\'s edit is sent with the version it was made on, and goes to review', async () => {
  const changes: unknown[] = []
  renderAt(clientWith(async () => PLAYER, { submitQuizChange: async (input: unknown) => { changes.push(input); return { requested: 8 } } }), EDIT_PAGE)

  await enter(await screen.findByLabelText(RIGHT_LABEL), 'Any player of the offence')
  await userEvent.click(screen.getByRole('button', { name: 'Send for review' }))

  expect(await screen.findByText(REJECTED_REASON)).toBeInTheDocument()
  expect(changes).toEqual([{ kind: 'update', question: { ...DRAFT_QUESTION, answer: 'Any player of the offence' }, baseVersion: 3 }])
})

// A field's error sits in its label, after the label's own text
const fill = async (label: RegExp, value: string) => { await enter(await screen.findByLabelText(label), value) }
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

  await userEvent.click(await screen.findByRole('link', { name: 'Add a question' }))
  await fillNewQuestion()
  await userEvent.click(screen.getByRole('button', { name: 'Send for review' }))

  expect(await screen.findByText(REJECTED_REASON)).toBeInTheDocument()
  expect(changes.map(({ kind, question }) => [kind, 'id' in question])).toEqual([['create', false]])
})

test('a trainer\'s new question opens under the id the server gave it', async () => {
  const opened: unknown[] = []
  renderAt(clientWith(async () => TRAINER, { submitQuizChange: async () => ({ applied: 'q_new' }), quizQuestion: async (input: unknown) => { opened.push(input); return { ...QUESTION, id: 'q_new' } } }), '/quiz/new')

  await fillNewQuestion()
  await userEvent.click(screen.getByRole('button', { name: 'Add the question' }))

  expect(await screen.findByText('q_new')).toBeInTheDocument()
  expect(opened).toEqual([{ id: 'q_new' }])
})

test('an option past the poll limit is refused in the form, which takes the person to it, before any call', async () => {
  const changes: unknown[] = []
  renderAt(clientWith(async () => ADMIN, { submitQuizChange: async (input: unknown) => { changes.push(input); return { requested: 8 } } }), EDIT_PAGE)

  const option = await screen.findByLabelText(RIGHT_LABEL)
  await enter(option, 'x'.repeat(101))
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Save' }))

  expect(await screen.findByRole('alert')).toBeInTheDocument()
  await waitFor(() => { expect(option).toHaveFocus() })
  await userEvent.click(screen.getByRole('button', { name: 'Save' }))
  expect(changes).toHaveLength(0)
})

test('an edit applied shows on the question page: it is read again', async () => {
  let poll = 'Before'
  renderAt(clientWith(async () => TRAINER, {
    quizQuestion: async () => ({ ...QUESTION, poll }),
    submitQuizChange: async () => { poll = 'After'; return { applied: 'pick_up' } }
  }), QUESTION_PAGE)
  expect(await screen.findByText('Before')).toBeInTheDocument()

  await userEvent.click(screen.getByRole('link', { name: 'Edit' }))
  await userEvent.click(await screen.findByRole('button', { name: 'Save' }))

  expect(await screen.findByText('After')).toBeInTheDocument()
  expect(screen.queryByText('Before')).not.toBeInTheDocument()
})

test('wrong options can be added and removed, and a blank explanation is none', async () => {
  const changes: Array<{ question: { wrong: string[]; explanation?: string } }> = []
  renderAt(clientWith(async () => TRAINER, { submitQuizChange: async (input: typeof changes[number]) => { changes.push(input); return { applied: 'pick_up' } } }), EDIT_PAGE)

  await userEvent.click(await screen.findByRole('button', { name: 'Add a wrong option' }))
  await fill(/^Wrong option 2/, 'The thrower')
  await userEvent.click(screen.getAllByRole('button', { name: 'Remove' })[0] as HTMLElement)
  await fill(/^Explanation/, 'Because')
  await fill(/^Explanation/, '')
  await userEvent.click(screen.getByRole('button', { name: 'Save' }))

  await waitFor(() => { expect(changes.map(({ question: { wrong, explanation } }) => ({ wrong, explanation }))).toEqual([{ wrong: ['The thrower'], explanation: undefined }]) })
})

test('a question the server refuses stays in the form, with why', async () => {
  const issues = [{ message: 'must not be blank' }, { message: 'the options must all differ' }]
  renderAt(clientWith(async () => TRAINER, { submitQuizChange: async () => { throw new ORPCError('BAD_REQUEST', { data: { issues } }) } }), EDIT_PAGE)

  await userEvent.click(await screen.findByRole('button', { name: 'Save' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('must not be blank, the options must all differ')
  expect(screen.getByLabelText(RIGHT_LABEL)).toHaveValue(RIGHT_OPTION)
})

test('an edit keeps the version it was opened on, though the question is read again while it is made', async () => {
  let version = 3
  const changes: Array<{ baseVersion: number }> = []
  renderAt(clientWith(async () => TRAINER, {
    quizDraft: async () => ({ ...DRAFT, version }),
    submitQuizChange: async (input: typeof changes[number]) => { changes.push(input); throw new ORPCError('BAD_REQUEST', { message: 'the question changed' }) }
  }), EDIT_PAGE)

  await enter(await screen.findByLabelText(RIGHT_LABEL), 'Mine')
  version = 4
  // The browser tab shown again a minute later: a live query would be read again here
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 60_000 })
  fireEvent(document, new Event('visibilitychange', { bubbles: true }))
  await userEvent.click(screen.getByRole('button', { name: 'Save' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('the question changed')
  await userEvent.click(screen.getByRole('button', { name: 'Save' }))

  await waitFor(() => { expect(changes.map(({ baseVersion }) => baseVersion)).toEqual([3, 3]) })
  expect(screen.getByLabelText(RIGHT_LABEL)).toHaveValue('Mine')
})
