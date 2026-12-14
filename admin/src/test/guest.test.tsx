import { fireEvent, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { BOT_TAB, GUEST, PICK_UP_QUESTION, REQUESTS, REQUESTS_PAGE, TRAININGS, TRAININGS_PAGE } from './fixtures'
import { clientWith, renderAt } from './render'

const guestAt = (path: string, procedures = {}) => renderAt(clientWith(async () => GUEST, procedures), path)

test('a guest sees the trainings and how many players are in, with nothing to change them', async () => {
  guestAt(TRAININGS_PAGE, { trainings: async () => TRAININGS.map(({ announced, ...training }) => ({ ...training, announced: announced && { ...announced, link: undefined } })) })

  expect(await screen.findByText('Cancelled')).toBeInTheDocument()
  expect(screen.getByText(/5 players in/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Cancel training' })).not.toBeInTheDocument()
  expect(screen.queryByRole('columnheader', { name: 'Actions' })).not.toBeInTheDocument()
})

test('a guest reads the settings, the bot\'s too, but cannot save them', async () => {
  guestAt('/settings')

  expect(await screen.findByRole('button', { name: 'Save' })).toBeDisabled()
  fireEvent.click(screen.getByRole('link', { name: BOT_TAB }))
  expect(await screen.findByLabelText(/let AI write/i)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
  expect(screen.getByText(/only the team can save/i)).toBeInTheDocument()
})

test('a guest reads the change requests, without who made them, and reviews none', async () => {
  guestAt('/requests', { quizRequests: async () => REQUESTS.map(request => ({ ...request, requester: null, reason: null })) })

  expect(await screen.findByText(PICK_UP_QUESTION)).toBeInTheDocument()
  expect(screen.queryByRole('columnheader', { name: 'By' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument()
  expect(screen.getByRole('link', { name: REQUESTS_PAGE })).toBeInTheDocument()
})

test('a guest reads the questions, but can neither archive one nor send a change', async () => {
  const { unmount } = guestAt('/quiz')
  expect(await screen.findByRole('link', { name: PICK_UP_QUESTION })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Archive' })).not.toBeInTheDocument()
  unmount()

  guestAt('/quiz/edit/pick_up')
  expect(await screen.findByRole('button', { name: 'Send for review' })).toBeDisabled()
})
