import { ORPCError } from '@orpc/client'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test } from 'vitest'
import { ADMIN, CATALOG, DRAFT, OLD_QUESTION, PICK_UP_QUESTION, PLAYER, QUESTION, QUESTION_PAGE, RIGHT_OPTION, SIGNAL_QUESTION, STALL_QUESTION, TRAINER } from './fixtures'
import { clientWith, enter, pick, renderAt } from './render'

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

  await userEvent.click(within(await header()).getByRole('button'))
  await waitFor(async () => { expect(await header()).toHaveAttribute('aria-sort', 'ascending') })
  expect(shownQuestions()).toEqual([STALL_QUESTION, SIGNAL_QUESTION, PICK_UP_QUESTION])

  await userEvent.click(within(await header()).getByRole('button'))
  await waitFor(async () => { expect(await header()).toHaveAttribute('aria-sort', 'descending') })
  expect(shownQuestions()).toEqual([PICK_UP_QUESTION, SIGNAL_QUESTION, STALL_QUESTION])
})

test('a phone, which has no headers, sorts with a select, both ways and back', async () => {
  renderAt(clientWith(async () => ADMIN), '/quiz')
  const sortBy = async (option: string) => { await pick(await screen.findByRole('combobox', { name: 'Sort by' }), option) }
  await screen.findByRole('link', { name: PICK_UP_QUESTION })
  const listed = shownQuestions()

  await sortBy('Question')
  await waitFor(() => { expect(shownQuestions()).toEqual([STALL_QUESTION, SIGNAL_QUESTION, PICK_UP_QUESTION]) })
  await sortBy('Question, reversed')
  await waitFor(() => { expect(shownQuestions()).toEqual([PICK_UP_QUESTION, SIGNAL_QUESTION, STALL_QUESTION]) })
  await sortBy('As listed')
  await waitFor(() => { expect(shownQuestions()).toEqual(listed) })
})

test('a long table is paged, and a page or a sort the table does not have still shows rows', async () => {
  const [question] = CATALOG.questions
  const questions = Array.from({ length: 30 }, (_, index) => ({ ...question, id: `q_${index}`, question: `Question ${index}` }))
  const quizQuestions = async () => ({ ...CATALOG, questions })
  const { unmount } = renderAt(clientWith(async () => ADMIN, { quizQuestions }), '/quiz')

  expect(await screen.findByText('1–25 of 30 questions')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled()
  await userEvent.click(screen.getByRole('button', { name: 'Next page' }))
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
  await pick(screen.getByRole('combobox', { name: 'Status' }), 'Archived')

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

  await userEvent.click(await screen.findByRole('button', { name: 'Unarchive' }))
  expect(changes).toHaveLength(0)
  await userEvent.click(within(screen.getByRole('region', { name: 'Unarchive' })).getByRole('button', { name: 'Unarchive' }))

  expect(await screen.findByRole('button', { name: 'Archive' })).toBeInTheDocument()
  expect(changes).toEqual([{ kind: 'unarchive', id: 'pick_up', baseVersion: 3 }])
})

test('a user archiving from the quiz table is told it is only a request, then sends the version the table shows', async () => {
  const changes: unknown[] = []
  renderAt(clientWith(async () => PLAYER, { submitQuizChange: async (input: unknown) => { changes.push(input); return { requested: 8 } } }), '/quiz?q=pick_up')

  await userEvent.click(await screen.findByRole('button', { name: 'Archive' }))
  expect(changes).toHaveLength(0)
  await userEvent.click(within(screen.getByRole('region', { name: 'Ask to archive' })).getByRole('button', { name: 'Ask to archive' }))

  expect(await screen.findByRole('status')).toHaveTextContent(/request 8/)
  expect(changes).toEqual([{ kind: 'archive', id: 'pick_up', baseVersion: 3 }])
})

test('a question shows its poll with the right option, the bot\'s answer and its history', async () => {
  renderAt(clientWith(async () => ADMIN), QUESTION_PAGE)

  expect(await screen.findByText('✓ Any offensive player')).toBeInTheDocument()
  expect(screen.getByRole('region', { name: 'Answer' })).toHaveTextContent(RIGHT_OPTION)
  expect(screen.getByText('Asked once')).toBeInTheDocument()
})

test('a flagged question says how many people flagged it and why; one nobody flagged says nothing', async () => {
  const { unmount } = renderAt(clientWith(async () => PLAYER, {
    quizQuestion: async () => ({ ...QUESTION, flags: [{ reason: 'unclear', flaggedAt: new Date(2027, 4, 7), mine: false }, { reason: 'typo', flaggedAt: new Date(2027, 4, 6), mine: false }] })
  }), QUESTION_PAGE)

  const flags = await screen.findByRole('region', { name: 'Flags' })
  expect(flags).toHaveTextContent(/2 people/)
  expect(within(flags).getAllByRole('listitem').map(item => item.textContent?.split(',')[0])).toEqual(['Unclear', 'Typo'])
  unmount()

  renderAt(clientWith(async () => PLAYER), QUESTION_PAGE)
  await screen.findByRole('region', { name: 'Poll' })
  expect(screen.queryByRole('region', { name: 'Flags' })).not.toBeInTheDocument()
})

test('only one\'s own flag has a button to remove it, a trainer\'s view included', async () => {
  const removed: unknown[] = []
  const other = { reason: 'unclear', flaggedAt: new Date(2027, 4, 7), mine: false }
  let flags = [other, { reason: 'typo', flaggedAt: new Date(2027, 4, 6), mine: true }]
  renderAt(clientWith(async () => TRAINER, {
    quizQuestion: async () => ({ ...QUESTION, flags }),
    removeMyQuizFlag: async (input: unknown) => { removed.push(input); flags = [other]; return { id: 'pick_up' } }
  }), QUESTION_PAGE)

  const [others, mine] = within(await screen.findByRole('region', { name: 'Flags' })).getAllByRole('listitem') as [HTMLElement, HTMLElement]
  expect(within(others).queryByRole('button')).not.toBeInTheDocument()
  await userEvent.click(within(mine).getByRole('button', { name: /remove your flag/i }))

  await waitFor(() => { expect(screen.queryByRole('button', { name: /remove your flag/i })).not.toBeInTheDocument() })
  expect(screen.getByRole('region', { name: 'Flags' })).toHaveTextContent(/1 person/)
  expect(removed).toEqual([{ id: 'pick_up' }])
})

test('an unknown question id says so inside the layout', async () => {
  renderAt(clientWith(async () => ADMIN, { quizQuestion: async () => { throw new ORPCError('NOT_FOUND') } }), '/quiz/nope')

  expect(await screen.findByText(/question is not there/i)).toBeInTheDocument()
  expect(screen.getByText('Alex')).toBeInTheDocument()
})

test('each filter narrows the questions, and "Any" lifts it', async () => {
  renderAt(clientWith(async () => ADMIN), '/quiz')
  await screen.findByRole('link', { name: PICK_UP_QUESTION })
  const narrow = async (label: string, option: string, shown: string[]) => {
    await pick(screen.getByRole('combobox', { name: label }), option)
    await waitFor(() => { expect(shownQuestions()).toEqual(shown) })
  }
  const all = [PICK_UP_QUESTION, STALL_QUESTION, SIGNAL_QUESTION]

  await narrow('Level', 'Medium', [SIGNAL_QUESTION])
  await narrow('Level', 'Any', all)
  await narrow('Indoor / outdoor', 'Indoor', [PICK_UP_QUESTION, SIGNAL_QUESTION])
  await narrow('Indoor / outdoor', 'Any', all)
  await narrow('Type', 'Hand signals', [SIGNAL_QUESTION])
  await narrow('Type', 'Rules', [PICK_UP_QUESTION, STALL_QUESTION])
  await narrow('Type', 'Any', all)
  await narrow('Status', 'Flagged', [STALL_QUESTION])
  await narrow('Status', 'In use', all)
  await enter(screen.getByLabelText('Search'), 'STALL')
  await waitFor(() => { expect(shownQuestions()).toEqual([STALL_QUESTION]) })
})

test('a filter the table does not have is left out of the URL\'s filters', async () => {
  renderAt(clientWith(async () => ADMIN), '/quiz?difficulty=impossible&mode=beach&signal=maybe')

  await screen.findByRole('link', { name: PICK_UP_QUESTION })
  expect(shownQuestions()).toEqual([PICK_UP_QUESTION, STALL_QUESTION, SIGNAL_QUESTION])
})

test('an archive the server refuses says why', async () => {
  renderAt(clientWith(async () => ADMIN, { submitQuizChange: async () => { throw new ORPCError('BAD_REQUEST', { message: 'Nothing changed: the question changed since it was opened' }) } }), QUESTION_PAGE)

  await userEvent.click(await screen.findByRole('button', { name: 'Archive' }))
  await userEvent.click(within(screen.getByRole('region', { name: 'Archive' })).getByRole('button', { name: 'Archive' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('the question changed since it was opened')
})
