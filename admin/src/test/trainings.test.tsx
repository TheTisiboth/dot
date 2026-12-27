import { ORPCError } from '@orpc/client'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test } from 'vitest'
import { ADMIN, MISSING_PLAYERS, NEXT, POST_LINK, TRAINER, TRAININGS, TRAININGS_PAGE, USUAL, dayIn } from './fixtures'
import { clientWith, enter, pick, pickDay, renderAt } from './render'

const LATER = new Date(2027, 5, 16, 19, 0)
const MOVE = 'Change training'
const CANCEL = 'Cancel training'
const ANNOUNCE = 'Announce now'
const CONFIRM_CANCEL = 'Cancel the training'
const CONFIRM_MOVE = 'Change the training'
const UNANNOUNCED = [...TRAININGS, { ...TRAININGS[0], scheduledAt: LATER, startsAt: LATER, announced: null, announceable: true }]
const ADD = 'Add a training'
const EXTRA_DAY = dayIn(30)

/** The button that opened the question has the same name. */
const confirmAnnounce = () => within(screen.getByRole('region', { name: ANNOUNCE })).getByRole('button', { name: ANNOUNCE })

test('the trainings page lists each training with its status, why and by whom it changed, and count, and offers what applies to it', async () => {
  renderAt(clientWith(async () => ADMIN), TRAININGS_PAGE)

  expect(await screen.findByRole('link', { name: MISSING_PLAYERS })).toHaveAttribute('href', POST_LINK)
  expect(screen.getByRole('cell', { name: /Cancelled.*Test game.*Ana/ })).toBeInTheDocument()
  expect(screen.getAllByRole('button', { name: 'Undo the change' })).toHaveLength(1)
})

test('a cancel asks for confirmation first, then calls the API once with the training', async () => {
  const calls: unknown[] = []
  renderAt(clientWith(async () => ADMIN, { cancelTraining: async (input: unknown) => { calls.push(input); return { training: TRAININGS[0], teamTold: 'told' } } }), TRAININGS_PAGE)

  await userEvent.click((await screen.findAllByRole('button', { name: CANCEL }))[0] as HTMLElement)
  expect(calls).toHaveLength(0)
  await userEvent.click(screen.getByRole('button', { name: CONFIRM_CANCEL }))

  await waitFor(() => { expect(screen.queryByRole('button', { name: CONFIRM_CANCEL })).not.toBeInTheDocument() })
  expect(calls).toEqual([{ scheduledAt: NEXT }])
})

test('a cancel sends the reason typed', async () => {
  const calls: unknown[] = []
  renderAt(clientWith(async () => ADMIN, { cancelTraining: async (input: unknown) => { calls.push(input); return { training: TRAININGS[0], teamTold: 'told' } } }), TRAININGS_PAGE)

  await userEvent.click((await screen.findAllByRole('button', { name: CANCEL }))[0] as HTMLElement)
  await enter(screen.getByLabelText(/Reason/), 'Test game')
  await userEvent.click(screen.getByRole('button', { name: CONFIRM_CANCEL }))

  await waitFor(() => { expect(calls).toEqual([{ scheduledAt: NEXT, reason: 'Test game' }]) })
})

test('a refused move shows what is wrong and keeps the form open', async () => {
  const refusal = new ORPCError('BAD_REQUEST', { message: 'Input validation failed', data: { issues: [{ message: 'Give a new time, a new place, or both' }] } })
  renderAt(clientWith(async () => ADMIN, { moveTraining: async () => { throw refusal } }), TRAININGS_PAGE)

  await userEvent.click((await screen.findAllByRole('button', { name: MOVE }))[0] as HTMLElement)
  await enter(screen.getByLabelText('New place'), 'Gym')
  await userEvent.click(screen.getByRole('button', { name: CONFIRM_MOVE }))

  expect(await screen.findByRole('alert')).toHaveTextContent(/new time, a new place/)
  expect(screen.getByRole('button', { name: CONFIRM_MOVE })).toBeInTheDocument()
  expect(screen.getByLabelText('New place')).toHaveValue('Gym')
})

test('a change sends the title typed, trimmed, and the row shows what it is instead', async () => {
  const calls: unknown[] = []
  const changed = { ...TRAININGS[0], state: 'moved' as const, title: 'Testspiel' }
  let trainings = TRAININGS.slice(0, 1)
  renderAt(clientWith(async () => ADMIN, {
    trainings: async () => trainings,
    moveTraining: async (input: unknown) => { calls.push(input); trainings = [changed]; return { training: changed, teamTold: 'told' } }
  }), TRAININGS_PAGE)

  await userEvent.click(await screen.findByRole('button', { name: MOVE }))
  await enter(screen.getByLabelText(/Title, if it is not/), ' Testspiel ')
  await userEvent.click(screen.getByRole('button', { name: CONFIRM_MOVE }))

  await waitFor(() => { expect(calls).toEqual([{ scheduledAt: NEXT, title: 'Testspiel' }]) })
  expect(await screen.findByRole('cell', { name: /Changed.*Testspiel/ })).toBeInTheDocument()
})

test('a change says whether the bot replies to the announcement: only once the training is announced', async () => {
  renderAt(clientWith(async () => ADMIN, { trainings: async () => UNANNOUNCED }), TRAININGS_PAGE)

  const [announced, unannounced] = await screen.findAllByRole('button', { name: MOVE })
  await userEvent.click(announced as HTMLElement)
  expect(screen.getByText(/reply to the announcement/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Back' }))
  await userEvent.click(unannounced as HTMLElement)
  expect(screen.getByText(/Not announced yet/)).toBeInTheDocument()
})

test('a cancelled training shows as such at once: the page reads its data again', async () => {
  let trainings = TRAININGS.slice(0, 1)
  renderAt(clientWith(async () => ADMIN, {
    trainings: async () => trainings,
    cancelTraining: async () => { trainings = trainings.map(training => ({ ...training, state: 'cancelled' })); return { training: trainings[0], teamTold: 'told' } }
  }), TRAININGS_PAGE)

  await userEvent.click(await screen.findByRole('button', { name: CANCEL }))
  await userEvent.click(screen.getByRole('button', { name: CONFIRM_CANCEL }))

  expect(await screen.findByRole('cell', { name: 'Cancelled' })).toBeInTheDocument()
})

test('a move sends only what was filled in', async () => {
  const calls: unknown[] = []
  renderAt(clientWith(async () => ADMIN, { moveTraining: async (input: unknown) => { calls.push(input); return { training: TRAININGS[0], teamTold: 'notAnnounced' } } }), TRAININGS_PAGE)

  await userEvent.click((await screen.findAllByRole('button', { name: MOVE }))[0] as HTMLElement)
  await enter(screen.getByLabelText('New place'), ' Gym ')
  await userEvent.click(screen.getByRole('button', { name: CONFIRM_MOVE }))

  await waitFor(() => { expect(calls).toEqual([{ scheduledAt: NEXT, time: undefined, location: { name: 'Gym', url: undefined } }]) })
})

test('a map link without its place is sent too, for the API to refuse rather than be lost', async () => {
  const calls: unknown[] = []
  renderAt(clientWith(async () => ADMIN, { moveTraining: async (input: unknown) => { calls.push(input); return { training: TRAININGS[0], teamTold: 'notAnnounced' } } }), TRAININGS_PAGE)

  await userEvent.click((await screen.findAllByRole('button', { name: MOVE }))[0] as HTMLElement)
  await enter(screen.getByLabelText(/^Map link/), 'https://maps.example')
  await userEvent.click(screen.getByRole('button', { name: CONFIRM_MOVE }))

  await waitFor(() => { expect(calls).toEqual([{ scheduledAt: NEXT, time: undefined, location: { name: '', url: 'https://maps.example' } }]) })
})

test('a change saved but not told to the team says so, until closed', async () => {
  renderAt(clientWith(async () => ADMIN, { cancelTraining: async () => ({ training: TRAININGS[0], teamTold: 'failed' }) }), TRAININGS_PAGE)

  await userEvent.click((await screen.findAllByRole('button', { name: CANCEL }))[0] as HTMLElement)
  await userEvent.click(screen.getByRole('button', { name: CONFIRM_CANCEL }))

  expect(await screen.findByRole('alert')).toHaveTextContent(/could not tell the team/)
  expect(screen.queryByRole('button', { name: CONFIRM_CANCEL })).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Close' }))
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

test('only a training the API would announce offers it, which asks for confirmation, calls it once and tells what became of each post', async () => {
  const calls: unknown[] = []
  let trainings = UNANNOUNCED
  renderAt(clientWith(async () => ADMIN, {
    trainings: async () => trainings,
    announceTraining: async (input: unknown) => {
      calls.push(input)
      trainings = trainings.map(training => ({ ...training, announceable: false }))
      return { announcement: { status: 'sent' }, keyRequest: { status: 'skipped', reason: 'off for summer' }, trainerRequest: { status: 'failed' } }
    }
  }), TRAININGS_PAGE)

  await userEvent.click(await screen.findByRole('button', { name: ANNOUNCE }))
  expect(calls).toHaveLength(0)
  await userEvent.click(confirmAnnounce())

  expect(await screen.findByText('Announcement: sent')).toBeInTheDocument()
  expect(screen.getByText('Key request: not sent (off for summer)')).toBeInTheDocument()
  expect(screen.getByText('Trainer request: failed')).toBeInTheDocument()
  expect(screen.getByRole('alert')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: ANNOUNCE })).not.toBeInTheDocument()
  expect(calls).toEqual([{ scheduledAt: LATER }])
})

test('a failed announcement says so, and Announce can be tried again', async () => {
  const notSent = { status: 'skipped', reason: 'announcement failed' }
  renderAt(clientWith(async () => ADMIN, { trainings: async () => UNANNOUNCED, announceTraining: async () => ({ announcement: { status: 'failed' }, keyRequest: notSent, trainerRequest: notSent }) }), TRAININGS_PAGE)

  await userEvent.click(await screen.findByRole('button', { name: ANNOUNCE }))
  await userEvent.click(confirmAnnounce())

  expect(await screen.findByRole('alert')).toHaveTextContent(/try Announce now again/)
  await userEvent.click(screen.getByRole('button', { name: 'Close' }))
  await userEvent.click(screen.getByRole('button', { name: ANNOUNCE }))
  expect(confirmAnnounce()).toBeEnabled()
})

test('a guest sees Announce, and is told that nothing was sent', async () => {
  const refusal = new ORPCError('FORBIDDEN', { message: 'Nothing changed: only the team can save' })
  renderAt(clientWith(async () => ({ ...TRAINER, role: 'guest' }), { trainings: async () => UNANNOUNCED, announceTraining: async () => { throw refusal } }), TRAININGS_PAGE)

  await userEvent.click(await screen.findByRole('button', { name: ANNOUNCE }))
  await userEvent.click(confirmAnnounce())

  expect(await screen.findByRole('alert')).toHaveTextContent(/Nothing changed/)
})

const pickDate = async (date: string) => {
  await userEvent.click(await screen.findByRole('button', { name: ADD }))
  await pickDay(screen.getByRole('combobox', { name: 'Date' }), date)
  return await screen.findByLabelText('Place')
}

test('a training is added on the date picked, from the usual time and place unless changed, and listed as extra', async () => {
  let trainings = TRAININGS
  const asked: unknown[] = []
  const calls: unknown[] = []
  renderAt(clientWith(async () => ADMIN, {
    trainings: async () => trainings,
    usualTraining: async (input: unknown) => { asked.push(input); return USUAL },
    addTraining: async (input: unknown) => {
      calls.push(input)
      const at = new Date(2027, 5, 11, 10, 15)
      const training = { scheduledAt: at, startsAt: at, location: USUAL.location, season: 'summer', state: 'extra' } as const
      trainings = [...TRAININGS, { ...training, announced: null, announceable: true }]
      return { training }
    }
  }), TRAININGS_PAGE)

  expect(await pickDate(EXTRA_DAY)).toHaveValue(USUAL.location.name)
  expect(asked).toEqual([{ date: EXTRA_DAY }])
  expect(screen.getByRole('combobox', { name: 'Start time' })).toHaveTextContent(USUAL.time)
  // Added too late for the automatic announcement
  expect(screen.getByText(new RegExp(ANNOUNCE))).toBeInTheDocument()
  await pick(screen.getByRole('combobox', { name: 'Start time' }), '10:15')
  await userEvent.click(screen.getByRole('button', { name: 'Add the training' }))

  expect(await screen.findByRole('cell', { name: 'Extra' })).toBeInTheDocument()
  expect(calls).toEqual([{ date: EXTRA_DAY, time: '10:15', location: USUAL.location }])
  expect(screen.queryByLabelText('Date')).not.toBeInTheDocument()
  expect(screen.getAllByRole('button', { name: CANCEL })).toHaveLength(2)
})

test('a training cannot be added on a past day', async () => {
  renderAt(clientWith(async () => ADMIN, { addTraining: async () => null }), TRAININGS_PAGE)

  await userEvent.click(await screen.findByRole('button', { name: ADD }))
  const picker = screen.getByRole('combobox', { name: 'Date' })
  const empty = picker.textContent
  await pickDay(picker, dayIn(-1))

  expect(picker).toHaveTextContent(empty)
})

test('a refused training says why and keeps what was typed', async () => {
  const refusal = new ORPCError('FORBIDDEN', { message: 'Nothing changed: only the team can save' })
  renderAt(clientWith(async () => ADMIN, { addTraining: async () => { throw refusal } }), TRAININGS_PAGE)

  await enter(await pickDate(EXTRA_DAY), 'Gym')
  await userEvent.click(screen.getByRole('button', { name: 'Add the training' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(/only the team can save/)
  expect(screen.getByLabelText('Place')).toHaveValue('Gym')
})
