import './helpers/testEnv'
import { afterEach, mock, test } from 'node:test'
import assert from 'node:assert/strict'
import { type contract, tournamentSchema } from '#adapters/api/contract'
import { tournamentProcedures } from '#adapters/api/tournaments'
import { auditLog } from '#adapters/db/auditLog'
import { sessions } from '#adapters/db/sessions'
import { tournamentRows } from '#adapters/db/tournaments'
import { type PanelUser } from '#panel/domain/access'
import { HOUR_MS } from '#shared/time'
import { tournaments } from '#tournament/application/tournaments'
import { isPast } from '#tournament/domain/templates'
import { type Player, type TournamentDetails, headcount } from '#tournament/domain/tournament'
import { type InferContractRouterInputs } from '@orpc/contract'
import { type ORPCError, call } from '@orpc/server'
import { startAt } from './helpers/clock'
import { migratedDatabase } from './helpers/database'

// Leo applies: the first to log in
const CUP = { name: 'Cup', startDate: '2027-07-03', endDate: '2027-07-04', location: 'Berlin', applicantId: 1 }
const LEO: PanelUser = { telegramId: '11', name: 'Leo', role: 'user' }
const KIM: PanelUser = { telegramId: '12', name: 'Kim', role: 'user' }
const TRAINER: PanelUser = { telegramId: '13', name: 'Sam', role: 'trainer' }
const GUEST: PanelUser = { telegramId: 'guest', name: 'Visitor', role: 'guest' }

const as = (user: PanelUser) => ({ context: { authentication: { user } } })
const refusedWith = (why: RegExp) => (error: ORPCError<string, unknown>) => error.code === 'BAD_REQUEST' && why.test(error.message)

const PANEL_URL = new URL('https://panel.example')

/** `chat`: what becomes of a post in the tournament chat, or that there is none. */
const build = async (chat: 'up' | 'down' | 'none' = 'up') => {
  startAt(new Date(2027, 2, 1))
  const database = await migratedDatabase()
  const logIn = async ({ telegramId, name }: PanelUser, username?: string) => { await sessions(database).create({ telegramId, name, username, expiresAt: new Date(Date.now() + HOUR_MS) }, new Date()) }
  await logIn(LEO, 'leo_ultimate')
  await logIn(KIM)
  const posts: string[] = []
  const reports: string[] = []
  const post = async (html: string) => {
    if (chat === 'down') throw new Error('Telegram is down')
    posts.push(html)
  }
  const api = tournamentProcedures({
    tournaments: tournaments({ store: tournamentRows(database), record: auditLog(database), post: chat === 'none' ? undefined : post, report: async text => { reports.push(text) }, panelUrl: PANEL_URL })
  })
  const add = async (details: object = {}, tellTeam = true) => await call(api.addTournament, { details: { ...CUP, ...details }, tellTeam }, as(LEO))
  const list = async (user = LEO) => await call(api.tournaments, undefined, as(user))
  const only = async (user = LEO) => {
    const [tournament, ...others] = await list(user)
    assert.ok(tournament)
    assert.equal(others.length, 0)
    return tournament
  }
  const answer = async (user: PanelUser, input: InferContractRouterInputs<typeof contract>['setAvailability']) => await call(api.setAvailability, input, as(user))
  const { id } = await add({}, false)
  const actions = async () => (await database.auditEntry.findMany({ orderBy: { id: 'asc' } })).map(({ action }) => action)
  return { api, database, logIn, add, posts, reports, list, only, answer, id, actions }
}

afterEach(() => { mock.timers.reset() })

const player = (availability: Player['availability'], matching: Player['matching']): Player => ({ id: 0, name: 'Kim', telegramId: null, addedBy: null, note: null, availability, matching })

test('the headcount splits who is in and who may be by matching, and counts together who cannot join', () => {
  const players = [player('in', 'fmp'), player('in', 'mmp'), player('in', 'mmp'), player('maybe', 'fmp'), player('out', 'fmp'), player('out', null)]

  assert.deepEqual(headcount(players), { fmp: { in: 1, maybe: 1 }, mmp: { in: 2, maybe: 0 }, out: 2 })
})

test('a tournament needs only its name, first day, place and who applies; it starts as not applied, what is left out is not known yet', async () => {
  const { only } = await build()

  const { details, status, players } = await only()

  assert.equal(status, 'notApplied')
  assert.deepEqual(players, [])
  assert.deepEqual({ name: details.name, startDate: details.startDate, division: details.division, applyBy: details.applyBy }, { name: 'Cup', startDate: '2027-07-03', division: null, applyBy: null })
})

test('without a last day, a tournament lasts one day', async () => {
  const { api, only, id } = await build()

  await call(api.updateTournament, { id, baseVersion: 1, details: { ...CUP, endDate: undefined } }, as(LEO))

  assert.equal((await only()).details.endDate, CUP.startDate)
})

test('the team sees who applies, with their Telegram username as of their last login; a guest sees neither', async () => {
  const { only, logIn } = await build()
  assert.deepEqual((await only(KIM)).applicant, { name: 'Leo', username: 'leo_ultimate' })

  await logIn({ ...LEO, name: 'Leo J' })

  assert.deepEqual((await only(KIM)).applicant, { name: 'Leo J', username: null })
  assert.equal((await only(GUEST)).applicant, null)
})

test('only someone who logged in to the panel can be in charge of applying', async () => {
  const { api, add, posts, only, id } = await build()
  const nobody = { ...CUP, applicantId: 99 }

  await assert.rejects(add(nobody), refusedWith(/logged in/))
  await assert.rejects(call(api.updateTournament, { id, baseVersion: 1, details: nobody }, as(LEO)), refusedWith(/logged in/))

  assert.equal((await only()).details.applicantId, CUP.applicantId)
  assert.deepEqual(posts, [])
})

test('whoever logged in can be picked to apply, each seeing which one they are, without a Telegram id; a guest sees nobody', async () => {
  const { api } = await build()

  assert.deepEqual(await call(api.tournamentMembers, undefined, as(KIM)), [{ id: 2, name: 'Kim', mine: true }, { id: 1, name: 'Leo', mine: false }])
  assert.deepEqual(await call(api.tournamentMembers, undefined, as(GUEST)), [])
})

test('the list goes from the soonest to the latest, whatever the order they were added in', async () => {
  const { add, list } = await build()
  await add({ name: 'Earlier', startDate: '2027-03-06', endDate: '2027-03-07' })

  assert.deepEqual((await list()).map(({ details }) => details.name), ['Earlier', 'Cup'])
})

test('a last day before the first, a day that does not exist and a link that is not a web page are refused', () => {
  const valid = (change: object) => tournamentSchema.safeParse({ ...CUP, ...change }).success

  assert.ok(valid({ endDate: CUP.startDate, website: 'https://example.com', telegramGroup: 'https://t.me/+abc' }))
  assert.ok(!valid({ endDate: '2027-07-02' }))
  assert.ok(!valid({ startDate: '2027-02-30' }))
  assert.ok(!valid({ website: 'javascript:alert(1)' }))
  assert.ok(!valid({ telegramGroup: 'ask Leo' }))
  assert.ok(!valid({ name: '  ' }))
  assert.ok(!valid({ applicantId: undefined }))
})

test('anyone on the team edits a tournament, and clears what they blank', async () => {
  const { api, only, id } = await build()
  await call(api.updateTournament, { id, baseVersion: 1, details: { ...CUP, teamFee: '200€' } }, as(KIM))
  assert.equal((await only()).details.teamFee, '200€')

  await call(api.updateTournament, { id, baseVersion: 2, details: { ...CUP, teamFee: ' ' } }, as(LEO))

  assert.equal((await only()).details.teamFee, null)
})

test('an edit made on an older version is refused, and keeps the edit made in between', async () => {
  const { api, only, id } = await build()
  await call(api.updateTournament, { id, baseVersion: 1, details: { ...CUP, location: 'Potsdam' } }, as(KIM))

  await assert.rejects(call(api.updateTournament, { id, baseVersion: 1, details: CUP }, as(LEO)), refusedWith(/reload/))

  assert.equal((await only()).details.location, 'Potsdam')
})

test('a status changed while someone edits the details survives their save', async () => {
  const { api, only, id } = await build()
  await call(api.setTournamentStatus, { id, status: 'applied' }, as(KIM))

  await call(api.updateTournament, { id, baseVersion: 1, details: { ...CUP, location: 'Potsdam' } }, as(LEO))

  const { status, details } = await only()
  assert.deepEqual([status, details.location], ['applied', 'Potsdam'])
})

test('a second answer replaces the first, and each sees which one is theirs', async () => {
  const { only, answer, id } = await build()
  await answer(LEO, { id, availability: 'in', matching: 'mmp' })
  await answer(KIM, { id, availability: 'maybe', matching: 'fmp', note: 'only Sunday' })
  await answer(LEO, { id, availability: 'out', matching: 'mmp' })

  const { players, headcount } = await only(KIM)

  assert.deepEqual(players.map(({ name, availability, note, mine }) => ({ name, availability, note, mine })), [
    { name: 'Leo', availability: 'out', note: null, mine: false },
    { name: 'Kim', availability: 'maybe', note: 'only Sunday', mine: true }
  ])
  assert.deepEqual(headcount, { fmp: { in: 0, maybe: 1 }, mmp: { in: 0, maybe: 0 }, out: 1 })
})

test('being in or maybe needs to say as what, not being able to join does not', async () => {
  const { answer, id } = await build()

  await assert.rejects(answer(LEO, { id, availability: 'in' } as never), (error: ORPCError<string, unknown>) => error.code === 'BAD_REQUEST')
  await answer(LEO, { id, availability: 'out' })
})

test('a pickup is added under the name of who brings them, and anyone takes them off', async () => {
  const { api, only, id } = await build()
  await call(api.addPickup, { id, name: 'Anja', availability: 'in', matching: 'fmp' }, as(LEO))
  const [pickup] = (await only()).players
  assert.deepEqual([pickup?.name, pickup?.addedBy, pickup?.mine], ['Anja', 'Leo', false])

  await call(api.removePickup, { playerId: pickup?.id ?? 0 }, as(KIM))

  assert.deepEqual((await only()).players, [])
})

test('a member\'s own answer cannot be taken off as a pickup', async () => {
  const { api, only, answer, id } = await build()
  await answer(LEO, { id, availability: 'in', matching: 'mmp' })
  const [mine] = (await only()).players

  await assert.rejects(call(api.removePickup, { playerId: mine?.id ?? 0 }, as(KIM)), refusedWith(/no longer on the list/))

  assert.equal((await only()).players.length, 1)
})

test('no Telegram id leaves the bot, and a guest gets the headcount without a name', async () => {
  const { only, answer, id } = await build()
  await answer(LEO, { id, availability: 'in', matching: 'mmp', note: 'knee hurts' })

  assert.ok(!('telegramId' in ((await only(KIM)).players[0] ?? {})))
  const seen = await only(GUEST)
  assert.deepEqual(seen.players, [])
  assert.equal(seen.headcount.mmp.in, 1)
})

test('deleting a tournament takes its players with it, from the audit log too', async () => {
  const { api, database, list, answer, id } = await build()
  await answer(LEO, { id, availability: 'in', matching: 'mmp', note: 'knee hurts' })

  await call(api.deleteTournament, { id }, as(TRAINER))

  assert.deepEqual(await list(), [])
  assert.equal(await database.tournamentPlayer.count(), 0)
  assert.ok(!JSON.stringify(await database.auditEntry.findMany()).includes('knee hurts'))
})

test('a change to a tournament that is gone is refused', async () => {
  const { api, answer, id } = await build()
  await call(api.deleteTournament, { id }, as(TRAINER))

  const changes = [
    call(api.updateTournament, { id, baseVersion: 1, details: CUP }, as(LEO)),
    call(api.setTournamentStatus, { id, status: 'applied' }, as(LEO)),
    call(api.addPickup, { id, name: 'Anja', availability: 'in', matching: 'fmp' }, as(LEO)),
    call(api.deleteTournament, { id }, as(TRAINER)),
    answer(LEO, { id, availability: 'out' })
  ]

  for (const change of changes) await assert.rejects(change, refusedWith(/no longer there/))
})

test('each change is audited, a member\'s own answer is not', async () => {
  const { api, only, answer, id, actions } = await build()
  await call(api.updateTournament, { id, baseVersion: 1, details: CUP }, as(LEO))
  await call(api.setTournamentStatus, { id, status: 'confirmed' }, as(LEO))
  await answer(LEO, { id, availability: 'out' })
  await call(api.addPickup, { id, name: 'Anja', availability: 'in', matching: 'fmp' }, as(LEO))
  await call(api.removePickup, { playerId: (await only()).players.find(({ addedBy }) => addedBy !== null)?.id ?? 0 }, as(LEO))
  await call(api.deleteTournament, { id }, as(TRAINER))

  assert.deepEqual(await actions(), ['addTournament', 'updateTournament', 'setTournamentStatus', 'addPickup', 'removePickup', 'deleteTournament'])
})

test('a new tournament is posted once, with what is known of it and the link to its page', async () => {
  const { add, posts, reports } = await build()

  const { id, teamTold } = await add({ surface: 'sand', applyBy: '2027-05-31' })

  assert.equal(teamTold, 'told')
  assert.equal(posts.length, 1)
  for (const part of ['Cup', 'Jul 3', '2027', 'Berlin', 'Sand', 'May 31', 'Leo', `href="https://panel.example/tournaments/${id}"`]) assert.ok(posts[0]?.includes(part), part)
  assert.deepEqual(reports, [])
})

test('what is not known yet is left out of the post', async () => {
  const { add, posts } = await build()

  await add()

  assert.equal(posts.length, 1)
  assert.doesNotMatch(posts.join(), /Apply by|null|undefined/)
})

test('the post escapes what people typed', async () => {
  const { add, posts } = await build()

  await add({ name: '<b>Cup</b> & co', location: 'a < b' })

  assert.ok(posts[0]?.includes('&lt;b&gt;Cup&lt;/b&gt; &amp; co'))
  assert.ok(posts[0]?.includes('a &lt; b'))
})

test('nothing is posted when whoever adds it says so, when it is already past, or without a tournament chat', async () => {
  const { add, posts, list } = await build()
  assert.equal((await add({}, false)).teamTold, 'notTold')
  assert.equal((await add({ startDate: '2027-02-06', endDate: '2027-02-07' })).teamTold, 'notTold')
  assert.equal((await list()).length, 3)
  assert.deepEqual(posts, [])
  mock.timers.reset()

  const withoutChat = await build('none')
  assert.equal((await withoutChat.add()).teamTold, 'notTold')
  assert.deepEqual([withoutChat.posts, withoutChat.reports], [[], []])
})

test('a tournament on its last day is not past, the next day it is', () => {
  const details = { endDate: '2027-07-04' } as TournamentDetails

  assert.equal(isPast(details, new Date(2027, 6, 4, 23, 59)), false)
  assert.equal(isPast(details, new Date(2027, 6, 5, 0, 1)), true)
})

test('editing a tournament or changing its status posts nothing', async () => {
  const { api, posts, id } = await build()

  await call(api.updateTournament, { id, baseVersion: 1, details: { ...CUP, location: 'Potsdam' } }, as(LEO))
  await call(api.setTournamentStatus, { id, status: 'applied' }, as(LEO))

  assert.deepEqual(posts, [])
})

test('a tournament whose post fails is kept; who adds it and the operators know the team was not told', async () => {
  const { add, reports, list } = await build('down')

  const { teamTold } = await add({ name: 'Unposted' })

  assert.equal(teamTold, 'failed')
  assert.ok((await list()).some(({ details }) => details.name === 'Unposted'))
  assert.equal(reports.length, 1)
  assert.ok(reports[0]?.includes('Unposted'))
})
