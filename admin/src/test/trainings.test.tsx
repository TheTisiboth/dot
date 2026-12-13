import { ORPCError } from '@orpc/client'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { expect, test } from 'vitest'
import { ADMIN, MISSING_PLAYERS, NEXT, POST_LINK, TRAININGS, TRAININGS_PAGE } from './fixtures'
import { clientWith, renderAt } from './render'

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

test('a cancelled training shows as such at once: the page reads its data again', async () => {
  let trainings = TRAININGS.slice(0, 1)
  renderAt(clientWith(async () => ADMIN, {
    trainings: async () => trainings,
    cancelTraining: async () => { trainings = trainings.map(training => ({ ...training, state: 'cancelled' })) }
  }), TRAININGS_PAGE)

  fireEvent.click(await screen.findByRole('button', { name: 'Cancel training' }))
  fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))

  expect(await screen.findByRole('cell', { name: 'Cancelled' })).toBeInTheDocument()
})

test('a move sends only what was filled in', async () => {
  const calls: unknown[] = []
  renderAt(clientWith(async () => ADMIN, { moveTraining: async (input: unknown) => { calls.push(input) } }), TRAININGS_PAGE)

  fireEvent.click((await screen.findAllByRole('button', { name: 'Change time or place' }))[0] as HTMLElement)
  fireEvent.change(screen.getByLabelText('New place'), { target: { value: ' Gym ' } })
  fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))

  await waitFor(() => { expect(calls).toEqual([{ scheduledAt: NEXT, time: undefined, location: { name: 'Gym', url: undefined } }]) })
})
