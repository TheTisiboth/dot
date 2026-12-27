import { ORPCError } from '@orpc/client'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test } from 'vitest'
import { PLAYER, REJECTED_REASON, REQUESTS, TRAINER, WRONG_OPTION } from './fixtures'
import { clientWith, enter, renderAt } from './render'

const REASON_LABEL = 'Why you reject it'
const REASON = 'Wrong rule'

test('a trainer approves a waiting request from the requests page', async () => {
  const reviews: unknown[] = []
  renderAt(clientWith(async () => TRAINER, { reviewQuizRequest: async (input: unknown) => { reviews.push(input); return { status: 'approved' } } }), '/requests')

  await userEvent.click(await screen.findByRole('button', { name: 'Approve' }))

  await screen.findByRole('button', { name: 'Approve' })
  expect(reviews).toEqual([{ id: 7, decision: 'approve' }])
  expect(screen.getByText(REJECTED_REASON)).toBeInTheDocument()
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

  expect(await screen.findByText(REJECTED_REASON)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument()
})

test('a review shows its outcome at once: the page reads the requests again', async () => {
  let requests = REQUESTS.slice(0, 1)
  renderAt(clientWith(async () => TRAINER, {
    quizRequests: async () => requests,
    reviewQuizRequest: async () => { requests = requests.map(request => ({ ...request, status: 'approved', effect: null })) }
  }), '/requests')

  await userEvent.click(await screen.findByRole('button', { name: 'Approve' }))

  expect(await screen.findByRole('cell', { name: 'Approved' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument()
})

test('a rejection sends the reason typed, and a refused one says why', async () => {
  const reviews: unknown[] = []
  const refusal = new ORPCError('BAD_REQUEST', { message: 'Input validation failed', data: { issues: [{ message: 'say why, the requester sees it' }] } })
  renderAt(clientWith(async () => TRAINER, { reviewQuizRequest: async (input: unknown) => { reviews.push(input); throw refusal } }), '/requests')

  await enter(await screen.findByLabelText(REASON_LABEL), REASON)
  await userEvent.click(screen.getByRole('button', { name: 'Reject' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('say why, the requester sees it')
  expect(screen.getByLabelText(REASON_LABEL)).toHaveValue(REASON)
  expect(reviews).toEqual([{ id: 7, decision: 'reject', reason: REASON }])
})

test('a refusal without details shows its message', async () => {
  renderAt(clientWith(async () => TRAINER, { reviewQuizRequest: async () => { throw new ORPCError('BAD_REQUEST', { message: 'Nothing changed: the request is no longer pending' }) } }), '/requests')

  await userEvent.click(await screen.findByRole('button', { name: 'Approve' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('Nothing changed: the request is no longer pending')
})

test('an approval refused because the question changed meanwhile shows the request as it now is', async () => {
  let requests = REQUESTS.slice(0, 1)
  renderAt(clientWith(async () => TRAINER, {
    quizRequests: async () => requests,
    reviewQuizRequest: async () => {
      requests = requests.map(request => ({ ...request, status: 'rejected', reason: 'Edited meanwhile', effect: null }))
      throw new ORPCError('BAD_REQUEST', { message: 'Nothing changed: the question changed since' })
    }
  }), '/requests')

  await userEvent.click(await screen.findByRole('button', { name: 'Approve' }))

  expect(await screen.findByRole('cell', { name: /rejected.*edited meanwhile/i })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument()
})
