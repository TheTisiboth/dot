import { ORPCError } from '@orpc/client'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test } from 'vitest'
import { APPLICATION_LABELS, SURFACE_LABELS } from '@/features/tournaments/labels'
import { formatMonth } from '@/lib/format'
import { type Tournament } from '@/features/tournaments/tournament'
import { PLAYER, TRAINER, dayIn, tournamentWith } from './fixtures'
import { clientWith, dayButton, enter, pick, pickDay, renderAt } from './render'

const LIST = '/tournaments'
const PAGE = '/tournaments/1'
const EDIT_PAGE = '/tournaments/edit/1'
const NEW_PAGE = '/tournaments/new'
const POST = /^Let the team answer in the tournament chat/
const IN = 'I\'m in'
const OUT = 'Can\'t join'
const ADD = 'Add the tournament'
const NAME = 'Summer Cup'
const SUNDAY = 'only Sunday'
const TODAY = 'Ends today'
const NEW_DAY = dayIn(90)
const FMP = 'Female-matching (FMP)'
const STATUS = 'Our application'
const ANSWER = 'Your answer'
const MONTH_VIEW = 'Month view'
const SHOW_WAITING = /^Show (them|it)$/
const refused = async () => { throw new ORPCError('FORBIDDEN', { message: 'Nothing changed: only the team can save' }) }
const MINE = { id: 9, name: PLAYER.name, availability: 'maybe', matching: 'fmp', note: SUNDAY, addedBy: null, captain: false, mine: true } as const

const headings = (level: number) => () => screen.queryAllByRole('heading', { level }).map(heading => heading.textContent)
const lineWith = (text: string) => screen.getAllByRole('paragraph').find(({ textContent }) => textContent.includes(text))
const names = headings(3)
const months = headings(2)
const recorder = () => {
  const calls: unknown[] = []
  return { calls, procedure: async (input: unknown) => { calls.push(input); return { id: 1 } } }
}

/** What a new tournament needs, whoever adds it applying. */
const fillIn = async () => {
  await enter(await screen.findByLabelText('Name'), NAME)
  await pickDay(screen.getByRole('combobox', { name: /^First day/ }), NEW_DAY)
  await enter(screen.getByLabelText(/^City/), 'Berlin')
}

test('the list shows the tournaments ahead, the last day included, and the past ones apart, latest first', async () => {
  const on = (id: number, name: string, start: number, end: number) => tournamentWith({ id, details: { name, startDate: dayIn(start), endDate: dayIn(end) } })
  const tournaments = async () => [on(1, 'Long ago', -90, -89), on(2, 'Last week', -8, -7), on(3, TODAY, -1, 0), on(4, 'Next month', 30, 31)]

  const { unmount } = renderAt(clientWith(async () => PLAYER, { tournaments }), LIST)
  await screen.findByText(TODAY)
  expect(names()).toEqual([TODAY, 'Next month'])
  expect(screen.getAllByRole('button', { name: IN })).toHaveLength(2)
  unmount()

  renderAt(clientWith(async () => PLAYER, { tournaments }), `${LIST}?when=past`)
  await screen.findByText('Last week')
  expect(names()).toEqual(['Last week', 'Long ago'])
  expect(screen.queryByRole('button', { name: IN })).not.toBeInTheDocument()
})

test('the tournaments are grouped under the month they start in, soonest first ahead and latest first in the past', async () => {
  const on = (id: number, startDate: string) => tournamentWith({ id, details: { name: `Cup ${id}`, startDate, endDate: startDate } })
  const tournaments = async () => [on(1, '2001-01-05'), on(2, '2001-02-05'), on(3, '2001-02-20'), on(4, '2099-03-10'), on(5, '2099-03-20'), on(6, '2099-05-01')]
  const { unmount } = renderAt(clientWith(async () => PLAYER, { tournaments }), LIST)

  await screen.findByText('Cup 4')
  expect(months()).toEqual([formatMonth(new Date(2099, 2)), formatMonth(new Date(2099, 4))])
  expect(names()).toEqual(['Cup 4', 'Cup 5', 'Cup 6'])
  unmount()

  renderAt(clientWith(async () => PLAYER, { tournaments }), `${LIST}?when=past`)
  await screen.findByText('Cup 3')
  expect(months()).toEqual([formatMonth(new Date(2001, 1)), formatMonth(new Date(2001, 0))])
  expect(names()).toEqual(['Cup 3', 'Cup 2', 'Cup 1'])
})

test('the answer filter keeps those still to answer, a Maybe included and those the team no longer plays left out, or those answered as picked, on the past ones too', async () => {
  const answering = (id: number, name: string, availability: 'in' | 'maybe' | 'out' | undefined, rest: Partial<Tournament> = {}) =>
    tournamentWith({ id, details: { name, startDate: dayIn(id), endDate: dayIn(id) }, players: availability ? [{ ...MINE, availability }] : [], ...rest })
  const tournaments = async () => [
    answering(-2, 'Played', 'in'), answering(-1, 'Skipped', 'out'),
    answering(1, 'Unanswered', undefined), answering(2, 'Maybe', 'maybe'), answering(3, 'Going', 'in'), answering(4, 'Skipping', 'out'),
    answering(5, 'Cancelled', undefined, { status: 'cancelled' }), answering(6, 'Refused', 'maybe', { status: 'notAccepted' })
  ]
  renderAt(clientWith(async () => PLAYER, { tournaments }), `${LIST}?answer=open`)

  await screen.findByText('Unanswered')
  expect(names()).toEqual(['Unanswered', 'Maybe'])
  await pick(screen.getByRole('combobox', { name: ANSWER }), IN)
  await waitFor(() => { expect(names()).toEqual(['Going']) })
  await userEvent.click(screen.getByRole('link', { name: 'Past' }))
  await waitFor(() => { expect(names()).toEqual(['Played']) })
  await pick(screen.getByRole('combobox', { name: ANSWER }), 'Maybe')
  await waitFor(() => { expect(names()).toEqual([]) })
  await userEvent.click(screen.getByRole('link', { name: 'Show all' }))
  await waitFor(() => { expect(names()).toEqual(['Skipped', 'Played']) })
})

test('a banner counts the tournaments ahead waiting for your answer, a Maybe included, and shows them; without any, or on the past ones, there is none', async () => {
  const answering = (id: number, availability: 'in' | 'maybe' | 'out' | undefined, rest: Partial<Tournament> = {}) =>
    tournamentWith({ id, details: { name: `Cup ${id}`, startDate: dayIn(id), endDate: dayIn(id) }, players: availability ? [{ ...MINE, availability }] : [], ...rest })
  const answers = [answering(-1, undefined), answering(1, undefined), answering(2, 'maybe'), answering(3, 'in'), answering(4, 'out'), answering(5, undefined, { status: 'cancelled' })]
  const { unmount } = renderAt(clientWith(async () => PLAYER, { tournaments: async () => answers }), LIST)

  await userEvent.click(await screen.findByRole('link', { name: SHOW_WAITING }))
  await waitFor(() => { expect(names()).toEqual(['Cup 1', 'Cup 2']) })
  expect(screen.queryByRole('link', { name: SHOW_WAITING })).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('link', { name: 'Past' }))
  await waitFor(() => { expect(names()).toEqual(['Cup -1']) })
  expect(screen.queryByRole('link', { name: SHOW_WAITING })).not.toBeInTheDocument()
  unmount()

  const view = renderAt(clientWith(async () => PLAYER, { tournaments: async () => answers.filter(({ id }) => id !== 1) }), LIST)
  await screen.findByText(/^1 tournament/)
  view.unmount()

  renderAt(clientWith(async () => PLAYER, { tournaments: async () => answers.filter(({ id }) => id > 2) }), LIST)
  await screen.findByText('Cup 3')
  expect(screen.queryByRole('link', { name: SHOW_WAITING })).not.toBeInTheDocument()
})

test('a filter that does not exist shows every tournament ahead', async () => {
  const tournaments = async () => [tournamentWith({ id: 1, details: { name: 'Unanswered' } }), tournamentWith({ id: 2, details: { name: 'Going' }, players: [{ ...MINE, availability: 'in' }] })]
  renderAt(clientWith(async () => PLAYER, { tournaments }), `${LIST}?answer=nope&status=nope`)

  await screen.findByText('Going')
  expect(names()).toEqual(['Unanswered', 'Going'])
})

test('the status filter keeps the tournaments where the team stands as picked, with the answer filter too; Show all drops both, and the waiting link shows every one waiting', async () => {
  const on = (id: number, status: Tournament['status'], availability?: 'in') =>
    tournamentWith({ id, status, details: { name: `Cup ${id}`, startDate: dayIn(id), endDate: dayIn(id) }, players: availability ? [{ ...MINE, availability }] : [] })
  const tournaments = async () => [on(1, 'notApplied'), on(2, 'confirmed', 'in'), on(3, 'confirmed'), on(4, 'applied')]
  renderAt(clientWith(async () => PLAYER, { tournaments }), `${LIST}?status=notApplied`)

  await screen.findByText('Cup 1')
  expect(names()).toEqual(['Cup 1'])
  await pick(screen.getByRole('combobox', { name: STATUS }), APPLICATION_LABELS.confirmed)
  await waitFor(() => { expect(names()).toEqual(['Cup 2', 'Cup 3']) })
  await pick(screen.getByRole('combobox', { name: ANSWER }), IN)
  await waitFor(() => { expect(names()).toEqual(['Cup 2']) })
  await pick(screen.getByRole('combobox', { name: ANSWER }), OUT)
  await waitFor(() => { expect(names()).toEqual([]) })
  await userEvent.click(screen.getByRole('link', { name: 'Show all' }))
  await waitFor(() => { expect(names()).toEqual(['Cup 1', 'Cup 2', 'Cup 3', 'Cup 4']) })
  await pick(screen.getByRole('combobox', { name: STATUS }), APPLICATION_LABELS.confirmed)
  await waitFor(() => { expect(names()).toEqual(['Cup 2', 'Cup 3']) })
  await userEvent.click(screen.getByRole('link', { name: SHOW_WAITING }))
  await waitFor(() => { expect(names()).toEqual(['Cup 1', 'Cup 3', 'Cup 4']) })
})

test('in the list, each count names who it counts, by matching, and takes focus so a tap shows them', async () => {
  renderAt(clientWith(async () => PLAYER), LIST)

  await screen.findByText(NAME)
  // getBy fails on two matches: each name is in one count only
  for (const name of ['Alex', 'Robin', 'Anja', 'Jo']) expect(screen.getByRole('img', { name: new RegExp(`\\b${name}\\b`) })).toBeInTheDocument()
  const count = screen.getByRole('img', { name: /Alex/ })
  count.focus()
  expect(count).toHaveFocus()
})

test('the first answer asks what you play as, then is sent with the note', async () => {
  const { calls, procedure } = recorder()
  renderAt(clientWith(async () => PLAYER, { setAvailability: procedure }), LIST)

  await userEvent.click(await screen.findByRole('button', { name: IN }))
  expect(calls).toEqual([])
  await userEvent.click(screen.getByLabelText(FMP))
  await enter(screen.getByLabelText(/^Note/), 'by car')
  await userEvent.click(screen.getByRole('button', { name: 'Save' }))

  await waitFor(() => { expect(calls).toEqual([{ id: 1, availability: 'in', matching: 'fmp', note: 'by car' }]) })
})

test('once you played as something, an answer is one tap, on another tournament too', async () => {
  const { calls, procedure } = recorder()
  const tournaments = async () => [tournamentWith({ players: [MINE] }), tournamentWith({ id: 2, details: { name: 'Other' }, players: [] })]
  renderAt(clientWith(async () => PLAYER, { tournaments, setAvailability: procedure }), LIST)

  await userEvent.click(within(await screen.findByRole('group', { name: /Other/ })).getByRole('button', { name: IN }))

  await waitFor(() => { expect(calls).toEqual([{ id: 2, availability: 'in', matching: 'fmp' }]) })
})

test('once answered, the buttons make way for one line; Change brings them back, and Back leaves the answer as it was', async () => {
  renderAt(clientWith(async () => PLAYER, { tournaments: async () => [tournamentWith({ players: [MINE] })] }), LIST)

  await screen.findByText(/You might join as FMP/)
  expect(lineWith('You might join as FMP')).toHaveTextContent(SUNDAY)
  expect(screen.queryByRole('button', { name: OUT })).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Change' }))
  expect(screen.getByRole('button', { name: 'Maybe' })).toHaveAttribute('aria-pressed', 'true')
  await userEvent.click(screen.getByRole('button', { name: 'Back' }))

  expect(screen.getByText(/You might join as FMP/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: OUT })).not.toBeInTheDocument()
})

test('changing your answer is saved whole, with the note being typed; who cannot join is never asked what they play as', async () => {
  const { calls, procedure } = recorder()
  renderAt(clientWith(async () => PLAYER, { tournaments: async () => [tournamentWith({ players: [MINE] })], setAvailability: procedure }), LIST)

  await userEvent.click(await screen.findByRole('button', { name: 'Change' }))
  expect(screen.getByLabelText(/^Note/)).toHaveValue(SUNDAY)
  await enter(screen.getByLabelText(/^Note/), 'on holiday')
  await userEvent.click(screen.getByRole('button', { name: OUT }))
  expect(screen.queryByLabelText(FMP)).not.toBeInTheDocument()
  expect(calls).toEqual([])
  await userEvent.click(screen.getByRole('button', { name: 'Save' }))

  await waitFor(() => { expect(calls).toEqual([{ id: 1, availability: 'out', matching: 'fmp', note: 'on holiday' }]) })
  expect(await screen.findByRole('button', { name: 'Change' })).toBeInTheDocument()
})

test('a deadline stands out when it is near, says when it is not known, and is left out once the team has applied', async () => {
  const deadlineOf = async (tournament: ReturnType<typeof tournamentWith>) => {
    const { unmount } = renderAt(clientWith(async () => PLAYER, { tournaments: async () => [tournament] }), LIST)
    await screen.findByText(NAME)
    const line = screen.queryByText(/deadline|Apply/)
    const seen = line && { text: line.textContent, standsOut: lineWith(line.textContent)?.className.includes('text-danger') }
    unmount()
    return seen
  }

  expect(await deadlineOf(tournamentWith({ details: { applyBy: dayIn(30) } }))).toEqual({ text: expect.stringContaining('in 30 days') as string, standsOut: false })
  expect((await deadlineOf(tournamentWith({ details: { applyBy: dayIn(5) } })))?.standsOut).toBe(true)
  expect((await deadlineOf(tournamentWith({ details: { applyBy: dayIn(-1) } })))?.standsOut).toBe(true)
  expect(await deadlineOf(tournamentWith({ details: { applyBy: null } }))).toEqual({ text: expect.stringContaining('not announced') as string, standsOut: false })
  expect(await deadlineOf(tournamentWith({ status: 'applied', details: { applyBy: dayIn(5) } }))).toBeNull()
})

test('the name of each who applies opens their Telegram chat, and is only a name without a username', async () => {
  const tournaments = async () => [tournamentWith({ applicants: [{ id: 3, name: 'Robin', username: null }, { id: 1, name: 'Sam', username: 'sam_ultimate' }] })]
  renderAt(clientWith(async () => PLAYER, { tournaments }), LIST)

  expect(await screen.findByRole('link', { name: 'Sam' })).toHaveAttribute('href', 'https://t.me/sam_ultimate')
  expect(screen.getByText(/In charge/)).toHaveTextContent('In charge of applying: Robin, Sam')
  expect(screen.queryByRole('link', { name: 'Robin' })).not.toBeInTheDocument()
})

test('the city opens the map, and is only a name without a map link', async () => {
  const map = 'https://maps.app.goo.gl/abc'
  const tournaments = async () => [tournamentWith({ details: { locationUrl: map } }), tournamentWith({ id: 2, details: { location: 'Potsdam' } })]
  renderAt(clientWith(async () => PLAYER, { tournaments }), LIST)

  expect(await screen.findByRole('link', { name: 'Berlin' })).toHaveAttribute('href', map)
  expect(screen.getByText('Potsdam')).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'Potsdam' })).not.toBeInTheDocument()
})

test('fees are shown in euros, with cents only when there are some', async () => {
  renderAt(clientWith(async () => PLAYER, { tournaments: async () => [tournamentWith({ details: { teamFee: 80, playerFee: 12.5 } })] }), PAGE)

  const details = await screen.findByRole('region', { name: 'Details' })
  expect(details).toHaveTextContent(/Team fee80€/)
  expect(details).toHaveTextContent(/Player fee12\.50€/)
})

test('a fee is saved as a number, and as none once blanked', async () => {
  const { calls, procedure } = recorder()
  renderAt(clientWith(async () => PLAYER, { tournaments: async () => [tournamentWith({ details: { teamFee: 200, playerFee: null } })], updateTournament: procedure }), EDIT_PAGE)

  await enter(await screen.findByLabelText(/^Team fee/), '')
  await enter(screen.getByLabelText(/^Player fee/), '12.5')
  await userEvent.click(screen.getByRole('button', { name: 'Save' }))

  await waitFor(() => { expect(calls).toEqual([expect.objectContaining({ details: expect.objectContaining({ teamFee: null, playerFee: 12.5 }) as object })]) })
})

test('a tournament\'s page counts and groups who joins, then who may, by matching, then who cannot, and takes only pickups off', async () => {
  const { calls, procedure } = recorder()
  renderAt(clientWith(async () => PLAYER, { removePickup: procedure }), PAGE)

  const joining = within(await screen.findByRole('region', { name: 'In 2' }))
  expect(joining.getByRole('group', { name: /^FMP.*1/ })).toHaveTextContent(/Female-matching.*Alex.*only Sunday/)
  expect(joining.getByRole('group', { name: /^MMP.*1/ })).toHaveTextContent(/Anja.*added by Alex/)
  const maybe = within(screen.getByRole('region', { name: 'Maybe 1' }))
  expect(maybe.getByRole('group', { name: /^FMP.*1/ })).toHaveTextContent(/Robin/)
  expect(maybe.queryByRole('group', { name: /^MMP/ })).not.toBeInTheDocument()
  expect(screen.getByRole('region', { name: /^Can't join 1/ })).toHaveTextContent(/Jo/)
  const removals = screen.getAllByRole('button', { name: /^Remove/ })
  expect(removals).toHaveLength(1)
  await userEvent.click(removals[0] as HTMLElement)

  await waitFor(() => { expect(calls).toEqual([{ playerId: 2 }]) })
})

test('a pickup is added by name, with what they play as', async () => {
  const { calls, procedure } = recorder()
  renderAt(clientWith(async () => PLAYER, { addPickup: procedure }), PAGE)

  await userEvent.click(await screen.findByRole('button', { name: 'Add a pickup' }))
  await enter(screen.getByLabelText('Name'), 'Flo')
  await userEvent.click(screen.getByLabelText('Male-matching (MMP)'))
  await userEvent.click(screen.getByLabelText('Not sure yet'))
  await userEvent.click(screen.getByRole('button', { name: 'Add the player' }))

  await waitFor(() => { expect(calls).toEqual([{ id: 1, name: 'Flo', availability: 'maybe', matching: 'mmp', note: null }]) })
})

test('the application status changes on the page itself', async () => {
  const { calls, procedure } = recorder()
  renderAt(clientWith(async () => PLAYER, { setTournamentStatus: procedure }), PAGE)

  await pick(await screen.findByRole('combobox', { name: STATUS }), APPLICATION_LABELS.confirmed)

  await waitFor(() => { expect(calls).toEqual([{ id: 1, status: 'confirmed' }]) })
})

test('only trainers see Delete, which asks for confirmation, then goes back to the list', async () => {
  const { unmount } = renderAt(clientWith(async () => PLAYER), PAGE)
  await screen.findByRole('heading', { name: NAME })
  expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()
  unmount()

  let tournaments = [tournamentWith()]
  renderAt(clientWith(async () => TRAINER, { tournaments: async () => tournaments, deleteTournament: async () => { tournaments = []; return { id: 1 } } }), PAGE)
  await userEvent.click(await screen.findByRole('button', { name: 'Delete' }))
  expect(tournaments).toHaveLength(1)
  await userEvent.click(within(screen.getByRole('region', { name: 'Delete the tournament' })).getByRole('button', { name: 'Delete the tournament' }))

  expect(await screen.findByText(/No tournament ahead/)).toBeInTheDocument()
})

test('a guest sees how many play, is told why there are no names, and that nothing was saved', async () => {
  renderAt(clientWith(async () => ({ ...TRAINER, role: 'guest' }), { tournaments: async () => [tournamentWith({ players: [] })], setAvailability: refused }), PAGE)

  expect(await screen.findByText(/^FMP/)).toBeInTheDocument()
  expect(screen.getAllByRole('img', { name: '1 joining' })).toHaveLength(2)
  expect(screen.getByRole('heading', { name: 'Players' })).toBeInTheDocument()
  expect(screen.getByText(/Only the team sees/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: OUT }))

  expect(await screen.findByRole('alert')).toHaveTextContent(/Nothing changed/)
})

test('a new tournament is applied for by who adds it, lasts one day unless said, is posted to the team, and opens once added', async () => {
  const { calls, procedure } = recorder()
  renderAt(clientWith(async () => PLAYER, { addTournament: procedure }), NEW_PAGE)

  await fillIn()
  await pick(screen.getByRole('combobox', { name: 'Surface' }), SURFACE_LABELS.sand)
  await userEvent.click(screen.getByRole('button', { name: ADD }))

  expect(await screen.findByRole('heading', { name: NAME })).toBeInTheDocument()
  expect(calls).toEqual([{ withAnswers: true, details: expect.objectContaining({ name: NAME, startDate: NEW_DAY, endDate: NEW_DAY, location: 'Berlin', surface: 'sand', applicantIds: [2] }) as object }])
})

test('a tournament added from the list opens, though the list was read before it existed', async () => {
  let tournaments: Tournament[] = []
  const addTournament = async () => { tournaments = [tournamentWith()]; return { id: 1, teamTold: 'told' } }
  renderAt(clientWith(async () => PLAYER, { tournaments: async () => tournaments, addTournament }), LIST)

  await userEvent.click(await screen.findByRole('link', { name: /^Add/ }))
  await fillIn()
  await userEvent.click(screen.getByRole('button', { name: ADD }))

  expect(await screen.findByRole('heading', { name: NAME })).toBeInTheDocument()
})

test('unticking the post adds the tournament without one; editing never offers it', async () => {
  const { calls, procedure } = recorder()
  const { unmount } = renderAt(clientWith(async () => PLAYER, { addTournament: procedure }), NEW_PAGE)

  await fillIn()
  await userEvent.click(screen.getByLabelText(POST))
  await userEvent.click(screen.getByRole('button', { name: ADD }))
  await waitFor(() => { expect(calls).toEqual([expect.objectContaining({ withAnswers: false })]) })
  unmount()

  renderAt(clientWith(async () => PLAYER), EDIT_PAGE)
  expect(await screen.findByLabelText('Name')).toBeInTheDocument()
  expect(screen.queryByLabelText(POST)).not.toBeInTheDocument()
})

test('a tournament saved but not posted says so instead of the form, with the way to it', async () => {
  renderAt(clientWith(async () => PLAYER, { addTournament: async () => ({ id: 1, teamTold: 'failed' }) }), NEW_PAGE)

  await fillIn()
  await userEvent.click(screen.getByRole('button', { name: ADD }))

  expect(await screen.findByRole('alert')).toHaveTextContent(/could not tell the team/)
  expect(screen.queryByRole('button', { name: ADD })).not.toBeInTheDocument()
  expect(screen.getByRole('link', { name: /Open the tournament/ })).toHaveAttribute('href', PAGE)
})

test('typing in a new tournament shows no error; Add sends nothing and shows what is missing, until it is filled in', async () => {
  const { calls, procedure } = recorder()
  renderAt(clientWith(async () => PLAYER, { addTournament: procedure }), NEW_PAGE)

  await enter(await screen.findByLabelText('Name'), NAME)
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()

  await userEvent.click(screen.getByRole('button', { name: ADD }))
  expect(await screen.findAllByRole('alert')).toHaveLength(2)
  await enter(screen.getByLabelText(/^City/), 'Berlin')
  await waitFor(() => { expect(screen.getAllByRole('alert')).toHaveLength(1) })
  expect(calls).toEqual([])

  await pickDay(screen.getByRole('combobox', { name: /^First day/ }), NEW_DAY)
  await waitFor(() => { expect(screen.queryByRole('alert')).not.toBeInTheDocument() })
  await userEvent.click(screen.getByRole('button', { name: ADD }))
  await waitFor(() => { expect(calls).toHaveLength(1) })
})

test('editing shows no error while typing; Save refuses a link that is not a web page', async () => {
  const { calls, procedure } = recorder()
  renderAt(clientWith(async () => PLAYER, { updateTournament: procedure }), EDIT_PAGE)

  await enter(await screen.findByLabelText(/^Website/), 'ask Sam')
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Save' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(/must be a link/)
  expect(calls).toEqual([])
})

test('an edit is sent with the version it was opened on, and a refused one keeps what was typed', async () => {
  const calls: unknown[] = []
  const refusal = new ORPCError('BAD_REQUEST', { message: 'Nothing changed: someone edited this tournament' })
  renderAt(clientWith(async () => PLAYER, { tournaments: async () => [tournamentWith({ version: 4 })], updateTournament: async (input: unknown) => { calls.push(input); throw refusal } }), EDIT_PAGE)

  await enter(await screen.findByLabelText('City'), 'Potsdam')
  await userEvent.click(screen.getByRole('button', { name: 'Save' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(/someone edited/)
  expect(screen.getByLabelText('City')).toHaveValue('Potsdam')
  expect(calls).toEqual([{ id: 1, baseVersion: 4, captainIds: [], details: { ...tournamentWith().details, location: 'Potsdam' } }])
})

test('moving the first day of a one-day tournament moves it whole', async () => {
  const { calls, procedure } = recorder()
  const tournaments = async () => [tournamentWith({ details: { startDate: dayIn(60), endDate: dayIn(60) } })]
  renderAt(clientWith(async () => PLAYER, { tournaments, updateTournament: procedure }), EDIT_PAGE)

  await pickDay(await screen.findByRole('combobox', { name: /^First day/ }), NEW_DAY)
  await userEvent.click(screen.getByRole('button', { name: 'Save' }))

  await waitFor(() => { expect(calls).toEqual([{ id: 1, baseVersion: 1, captainIds: [], details: expect.objectContaining({ startDate: NEW_DAY, endDate: NEW_DAY }) as object }]) })
})

test.each([/^First day/, /^Last day/, /^Apply by/])('a day in the past cannot be picked, today can: %s', async label => {
  renderAt(clientWith(async () => PLAYER), NEW_PAGE)
  const picker = await screen.findByRole('combobox', { name: label })
  const empty = picker.textContent

  await pickDay(picker, dayIn(-1))
  expect(picker).toHaveTextContent(empty)

  await userEvent.keyboard('{Escape}')
  await pickDay(picker, dayIn(0))
  expect(picker).not.toHaveTextContent(empty)
})

test('a last day before the first day cannot be picked', async () => {
  renderAt(clientWith(async () => PLAYER), NEW_PAGE)

  await pickDay(await screen.findByRole('combobox', { name: /^First day/ }), dayIn(40))
  const last = screen.getByRole('combobox', { name: /^Last day/ })
  const shown = last.textContent
  await waitFor(() => { expect(screen.queryByRole('dialog')).not.toBeInTheDocument() })
  await pickDay(last, dayIn(39))
  expect(last).toHaveTextContent(shown)

  await userEvent.keyboard('{Escape}')
  await pickDay(last, dayIn(41))
  expect(last).not.toHaveTextContent(shown)
})

test('the last day shows the first day until another is picked, and its calendar opens on it', async () => {
  renderAt(clientWith(async () => PLAYER), NEW_PAGE)

  const first = await screen.findByRole('combobox', { name: /^First day/ })
  await pickDay(first, NEW_DAY)
  const last = screen.getByRole('combobox', { name: /^Last day/ })
  expect(last).toHaveTextContent(first.textContent)
  await userEvent.click(last)

  const calendar = await screen.findByRole('dialog')
  expect(within(calendar).getByRole('gridcell', { selected: true })).toContainElement(dayButton(calendar, NEW_DAY))
})

test('several people can be put in charge, each taken off again, but never nobody', async () => {
  const { calls, procedure } = recorder()
  renderAt(clientWith(async () => PLAYER, { updateTournament: procedure }), EDIT_PAGE)
  const inCharge = within(await screen.findByRole('group', { name: /^In charge/ }))

  await userEvent.click(inCharge.getByRole('button', { name: 'Remove Sam' }))
  await userEvent.click(screen.getByRole('button', { name: 'Save' }))
  expect(await inCharge.findByRole('alert')).toHaveTextContent(/pick who applies/)
  expect(calls).toEqual([])

  for (const name of [PLAYER.name, 'Sam']) await pick(inCharge.getByRole('combobox', { name: 'Add someone' }), name)
  await waitFor(() => { expect(inCharge.queryByRole('alert')).not.toBeInTheDocument() })
  expect(inCharge.getAllByRole('button', { name: /^Remove/ })).toHaveLength(2)
  await userEvent.click(screen.getByRole('button', { name: 'Save' }))

  await waitFor(() => { expect(calls).toEqual([expect.objectContaining({ id: 1, baseVersion: 1, details: expect.objectContaining({ applicantIds: [2, 1] }) as object })]) })
})

test('captains are picked among whoever answered, playing or not, never a pickup, then come first with a tag', async () => {
  const { calls, procedure } = recorder()
  const kim = { ...MINE, name: 'Kim', availability: 'in', captain: true } as const
  const tournament = tournamentWith()
  const tournaments = async () => [{ ...tournament, players: [...tournament.players, kim] }]
  const { unmount } = renderAt(clientWith(async () => PLAYER, { tournaments, updateTournament: procedure }), EDIT_PAGE)
  const captains = within(await screen.findByRole('group', { name: 'Captains' }))

  await userEvent.click(captains.getByRole('combobox'))
  expect((await screen.findAllByRole('option')).map(option => option.textContent)).toEqual(['Alex', 'Robin', 'Jo'])
  await userEvent.click(screen.getByRole('option', { name: 'Jo' }))
  await userEvent.click(screen.getByRole('button', { name: 'Save' }))
  await waitFor(() => { expect(calls).toEqual([expect.objectContaining({ captainIds: [9, 4] })]) })
  unmount()

  renderAt(clientWith(async () => PLAYER, { tournaments }), PAGE)
  expect(await screen.findByRole('region', { name: /^In / })).toHaveTextContent(/Kim.*Captain.*Alex/)
  expect(screen.getAllByText('Captain')).toHaveLength(1)
})

test('the time plan is added once it is known, and opens from the tournament\'s page', async () => {
  const timePlan = 'https://cup.example/plan'
  const { calls, procedure } = recorder()
  const { unmount } = renderAt(clientWith(async () => PLAYER, { updateTournament: procedure }), EDIT_PAGE)
  await enter(await screen.findByLabelText(/time plan/), timePlan)
  await userEvent.click(screen.getByRole('button', { name: 'Save' }))
  await waitFor(() => { expect(calls).toEqual([{ id: 1, baseVersion: 1, captainIds: [], details: expect.objectContaining({ timePlan }) as object }]) })
  unmount()

  renderAt(clientWith(async () => PLAYER, { tournaments: async () => [tournamentWith({ details: { website: null, timePlan } })] }), PAGE)
  expect(await screen.findByRole('link', { name: 'Time plan' })).toHaveAttribute('href', timePlan)
})

test('long notes are cut until asked for whole; short ones are shown as they are', async () => {
  const withNotes = (notes: string) => clientWith(async () => PLAYER, { tournaments: async () => [tournamentWith({ details: { notes } })] })
  const { unmount } = renderAt(withNotes('Indoor shoes only'), PAGE)
  await screen.findByText('Indoor shoes only')
  expect(screen.queryByRole('button', { name: 'Show more' })).not.toBeInTheDocument()
  unmount()

  renderAt(withNotes('Indoor shoes only. '.repeat(50)), PAGE)
  await userEvent.click(await screen.findByRole('button', { name: 'Show more' }))
  expect(screen.getByRole('button', { name: 'Show less' })).toHaveAttribute('aria-expanded', 'true')
})

test('a tournament that is gone says so, with a way back', async () => {
  renderAt(clientWith(async () => PLAYER), '/tournaments/99')

  expect(await screen.findByText(/not there/)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /Back to the tournaments/ })).toHaveAttribute('href', LIST)
})

test('editing a tournament that is gone says so, with a way back', async () => {
  renderAt(clientWith(async () => PLAYER), '/tournaments/edit/99')

  expect(await screen.findByText(/not there/)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /Back to the tournaments/ })).toHaveAttribute('href', LIST)
})

test('a tournament deleted while its page is open says it is gone', async () => {
  let reads = 0
  const tournaments = async () => reads++ === 0 ? [tournamentWith()] : []
  renderAt(clientWith(async () => TRAINER, { tournaments }), PAGE)

  await pick(await screen.findByRole('combobox', { name: STATUS }), APPLICATION_LABELS.confirmed)

  expect(await screen.findByText(/not there/)).toBeInTheDocument()
})

test('a refused status change goes back to the status saved, and says why', async () => {
  renderAt(clientWith(async () => PLAYER, { setTournamentStatus: refused }), PAGE)

  const status = await screen.findByRole('combobox', { name: STATUS })
  await pick(status, APPLICATION_LABELS.confirmed)

  expect(await screen.findByRole('alert')).toHaveTextContent(/only the team can save/)
  await waitFor(() => { expect(status).toHaveTextContent(APPLICATION_LABELS[tournamentWith().status]) })
})

test('a refused answer leaves none picked, and says why', async () => {
  const tournaments = async () => [tournamentWith({ players: [MINE] }), tournamentWith({ id: 2, details: { name: 'Other' }, players: [] })]
  renderAt(clientWith(async () => PLAYER, { tournaments, setAvailability: refused }), LIST)

  const answers = within(await screen.findByRole('group', { name: /Other/ }))
  await userEvent.click(answers.getByRole('button', { name: IN }))

  expect(await screen.findByRole('alert')).toHaveTextContent(/only the team can save/)
  await waitFor(() => { expect(answers.getByRole('button', { name: IN })).toHaveAttribute('aria-pressed', 'false') })
})

test('the month view opens the calendar on the month of the next tournament, or on this month when none is ahead', async () => {
  const past = tournamentWith({ id: 1, details: { name: 'Played', startDate: dayIn(-9), endDate: dayIn(-9) } })
  const nextDay = '2099-04-10'
  const ahead = tournamentWith({ id: 2, details: { name: 'Next', startDate: nextDay, endDate: nextDay } })
  const { unmount } = renderAt(clientWith(async () => PLAYER, { tournaments: async () => [past, ahead] }), `${LIST}?when=past`)

  expect(await screen.findByRole('link', { name: MONTH_VIEW })).toHaveAttribute('href', '/calendar?month=2099-04')
  unmount()

  renderAt(clientWith(async () => PLAYER, { tournaments: async () => [past] }), LIST)
  expect(await screen.findByRole('link', { name: MONTH_VIEW })).toHaveAttribute('href', '/calendar')
})

test('who answered in the chat without saying what they play as is listed apart, and asked for it on the page', async () => {
  const { calls, procedure } = recorder()
  const unset = tournamentWith({ headcount: { fmp: { in: 0, maybe: 0 }, mmp: { in: 0, maybe: 0 }, unset: { in: 1, maybe: 0 }, out: 0 }, players: [{ ...MINE, availability: 'in', matching: null, note: null }] })
  renderAt(clientWith(async () => PLAYER, { tournaments: async () => [unset], setAvailability: procedure }), PAGE)

  expect(await screen.findByRole('group', { name: /not set.*1/ })).toHaveTextContent(PLAYER.name)
  await userEvent.click(screen.getByRole('button', { name: 'Answer' }))
  await userEvent.click(screen.getByLabelText(FMP))
  await userEvent.click(screen.getByRole('button', { name: 'Save' }))

  await waitFor(() => { expect(calls).toEqual([{ id: 1, availability: 'in', matching: 'fmp', note: null }]) })
})
