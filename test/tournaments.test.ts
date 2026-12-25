import '#test/helpers/testEnv'
import { afterEach, mock, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { type contract, tournamentSchema } from '#adapters/api/contract'
import { tournamentProcedures } from '#adapters/api/tournaments'
import { auditLog } from '#adapters/db/auditLog'
import { sessions } from '#adapters/db/sessions'
import { tournamentRows } from '#adapters/db/tournaments'
import { type PanelUser } from '#panel/domain/access'
import { HOUR_MS } from '#shared/time'
import { tournaments } from '#tournament/application/tournaments'
import { type Player, type TournamentDetails, headcount, isPast } from '#tournament/domain/tournament'
import { type LivePost } from '#tournament/ports'
import { type InferContractRouterInputs } from '@orpc/contract'
import { type ORPCError, call } from '@orpc/server'
import { REWRITE_INTERVAL_MS } from '#tournament/application/livePosts'
import { testConfig } from '#test/fixtures/config'
import { advance, settle, startAt } from '#test/helpers/clock'
import { migratedDatabase } from '#test/helpers/database'

// Leo applies: the first to log in
const CUP = { name: 'Cup', startDate: '2027-07-03', endDate: '2027-07-04', location: 'Berlin', applicantIds: [1] }
const LEO: PanelUser = { telegramId: '11', name: 'Leo', role: 'user' }
const KIM: PanelUser = { telegramId: '12', name: 'Kim', role: 'user' }
const TRAINER: PanelUser = { telegramId: '13', name: 'Sam', role: 'trainer' }
const GUEST: PanelUser = { telegramId: 'guest', name: 'Visitor', role: 'guest' }

const as = (user: PanelUser) => ({ context: { authentication: { user } } })
const refusedWith = (why: RegExp) => (error: ORPCError<string, unknown>) => error.code === 'BAD_REQUEST' && why.test(error.message)

const PANEL_URL = new URL('https://panel.example')
const FIRST_POST_ID = 70

/** `chat`: what becomes of a post in the tournament chat, or that there is none. `chatIs` changes it. */
const build = async (chat: 'up' | 'down' | 'none' = 'up') => {
  startAt(new Date(2027, 2, 1))
  const database = await migratedDatabase()
  const logIn = async ({ telegramId, name }: PanelUser, username?: string) => { await sessions(database).create({ telegramId, name, username, expiresAt: new Date(Date.now() + HOUR_MS) }, new Date()) }
  await logIn(LEO, 'leo_ultimate')
  await logIn(KIM)
  const posts: string[] = []
  const edits: Array<LivePost & { postId: number }> = []
  const repliesTo: Array<number | undefined> = []
  const reports: string[] = []
  let state = chat
  const chatIs = (next: typeof chat) => { state = next }
  const post = async (html: string, replyTo?: number) => {
    if (state === 'down') throw new Error('Telegram is down')
    repliesTo.push(replyTo)
    return FIRST_POST_ID - 1 + posts.push(html)
  }
  const pins: Array<[number, 'pinned' | 'unpinned']> = []
  /** Pins and rewrites, in the order Telegram finished them. */
  const done: string[] = []
  let mayPin = true
  const pinning = (as: 'pinned' | 'unpinned') => async (postId: number) => {
    if (!mayPin) throw new Error('not enough rights')
    // Slower than a rewrite: whatever does not wait for it goes first
    for (let turn = 0; turn < 20; turn++) await Promise.resolve()
    pins.push([postId, as])
    done.push(as)
  }
  const pinsAllowed = (allowed: boolean) => { mayPin = allowed }
  const editLive = async (postId: number, live: LivePost) => {
    if (state === 'down') throw new Error('Telegram is down')
    edits.push({ postId, ...live })
    done.push('rewritten')
  }
  const settings = { ...testConfig().team.tournaments }
  const store = tournamentRows(database)
  const useCases = tournaments({ store, settings: () => settings, record: auditLog(database), chat: chat === 'none' ? undefined : { post, postLive: async ({ html }) => await post(html), editLive, pin: pinning('pinned'), unpin: pinning('unpinned') }, report: async text => { reports.push(text) }, panelUrl: PANEL_URL })
  const api = tournamentProcedures({ tournaments: useCases })
  const add = async (details: object = {}, withAnswers = true) => await call(api.addTournament, { details: { ...CUP, ...details }, withAnswers }, as(LEO))
  /** One the chat was never told of. */
  const addUnposted = async (details: object = {}) => ({ id: await store.add(tournamentSchema.parse({ ...CUP, ...details })) })
  const list = async (user = LEO) => await call(api.tournaments, undefined, as(user))
  const only = async (user = LEO) => {
    const [tournament, ...others] = await list(user)
    assert.ok(tournament)
    assert.equal(others.length, 0)
    return tournament
  }
  const answer = async (user: PanelUser, input: InferContractRouterInputs<typeof contract>['setAvailability']) => await call(api.setAvailability, input, as(user))
  const { id } = await add({}, false)
  // The one every test starts with counts for none of them
  for (const list of [posts, repliesTo, reports]) list.length = 0
  const tap = async ({ telegramId, name }: PanelUser, tournamentId: number, availability: Player['availability']) => await useCases.answerFromChat(tournamentId, availability, { telegramId, name }, new Date())
  const actions = async () => (await database.auditEntry.findMany({ orderBy: { id: 'asc' } })).map(({ action }) => action)
  /** The daily checks from one day to another, both included. */
  const checkDaily = async (from: Date, to: Date) => { for (const day = new Date(from); day <= to; day.setDate(day.getDate() + 1)) await useCases.remindOfDeadlines(new Date(day)) }
  return { api, settings, database, useCases, logIn, add, addUnposted, tap, edits, pins, done, pinsAllowed, posts, repliesTo, reports, chatIs, checkDaily, list, only, answer, id, actions }
}

afterEach(() => { mock.timers.reset() })

const player = (availability: Player['availability'], matching: Player['matching']): Player => ({ id: 0, name: 'Kim', telegramId: null, addedBy: null, captain: false, note: null, availability, matching })

test('the headcount splits who is in and who may be by matching, apart from who never said theirs, and counts together who cannot join', () => {
  const players = [player('in', 'fmp'), player('in', 'mmp'), player('in', 'mmp'), player('maybe', 'fmp'), player('out', 'fmp'), player('out', null), player('in', null)]

  assert.deepEqual(headcount(players), { fmp: { in: 1, maybe: 1 }, mmp: { in: 2, maybe: 0 }, unset: { in: 1, maybe: 0 }, out: 2 })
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
  assert.deepEqual((await only(KIM)).applicants, [{ id: 1, name: 'Leo', username: 'leo_ultimate' }])

  await logIn({ ...LEO, name: 'Leo J' })

  assert.deepEqual((await only(KIM)).applicants, [{ id: 1, name: 'Leo J', username: null }])
  assert.deepEqual((await only(GUEST)).applicants, [])
})

test('two applicants are in charge together, named in the post and the reminder; an edit replaces them, a refused one does not', async () => {
  const { api, add, list, posts, checkDaily } = await build()
  const pair = { ...CUP, applyBy: DEADLINE, applicantIds: [1, 2] }
  const { id } = await add(pair)
  const inCharge = async () => (await list()).find(tournament => tournament.id === id)?.applicants.map(({ name }) => name)
  assert.deepEqual(await inCharge(), ['Kim', 'Leo'])

  await checkDaily(may(24), may(24))
  assert.equal(posts.length, 2)
  for (const post of posts) assert.ok(post.includes('Kim') && post.includes('Leo'))

  await call(api.updateTournament, { id, baseVersion: 1, details: { ...pair, applicantIds: [2] } }, as(LEO))
  assert.deepEqual(await inCharge(), ['Kim'])
  await assert.rejects(call(api.updateTournament, { id, baseVersion: 1, details: pair }, as(LEO)), refusedWith(/reload/))
  assert.deepEqual(await inCharge(), ['Kim'])
})

test('only someone who logged in to the panel can be in charge of applying', async () => {
  const { api, add, posts, only, id } = await build()
  const nobody = { ...CUP, applicantIds: [1, 99] }

  await assert.rejects(add(nobody), refusedWith(/logged in/))
  await assert.rejects(call(api.updateTournament, { id, baseVersion: 1, details: nobody }, as(LEO)), refusedWith(/logged in/))

  assert.deepEqual((await only()).details.applicantIds, CUP.applicantIds)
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
  assert.ok(!valid({ locationUrl: 'javascript:alert(1)' }))
  assert.ok(!valid({ timePlan: 'javascript:alert(1)' }))
  assert.ok(!valid({ teamFee: -1 }))
  assert.ok(!valid({ name: '  ' }))
  assert.ok(!valid({ applicantIds: [] }))
})

test('anyone on the team edits a tournament, and clears what they blank', async () => {
  const { api, only, id } = await build()
  await call(api.updateTournament, { id, baseVersion: 1, details: { ...CUP, teamFee: 200 } }, as(KIM))
  assert.equal((await only()).details.teamFee, 200)

  await call(api.updateTournament, { id, baseVersion: 2, details: { ...CUP, teamFee: null } }, as(LEO))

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
  assert.deepEqual(headcount, { fmp: { in: 0, maybe: 1 }, mmp: { in: 0, maybe: 0 }, unset: { in: 0, maybe: 0 }, out: 1 })
})

test('being in or maybe needs to say as what, not being able to join does not', async () => {
  const { answer, id } = await build()

  await assert.rejects(answer(LEO, { id, availability: 'in' } as never), (error: ORPCError<string, unknown>) => error.code === 'BAD_REQUEST')
  await answer(LEO, { id, availability: 'out' })
})

test('any player but a pickup can be captain whatever their answer, now or later, until an edit replaces them; the audit log has their ids, no name', async () => {
  const { api, database, only, answer, id } = await build()
  await answer(LEO, { id, availability: 'in', matching: 'mmp' })
  await answer(KIM, { id, availability: 'in', matching: 'fmp' })
  await answer(TRAINER, { id, availability: 'maybe', matching: 'mmp' })
  await call(api.addPickup, { id, name: 'Anja', availability: 'in', matching: 'fmp' }, as(LEO))
  const captains = async () => (await only()).players.filter(({ captain }) => captain).map(({ name }) => name)
  const edit = async (baseVersion: number, captainIds?: number[]) => { await call(api.updateTournament, { id, baseVersion, details: CUP, captainIds }, as(KIM)) }
  const { players } = await only()

  await edit(1, players.map(player => player.id))
  assert.deepEqual(await captains(), ['Leo', 'Kim', 'Sam'])
  await edit(2)
  assert.deepEqual(await captains(), ['Leo', 'Kim', 'Sam'])

  await answer(LEO, { id, availability: 'in', matching: 'mmp', note: 'only Sunday' })
  await answer(KIM, { id, availability: 'out', matching: 'fmp' })
  assert.deepEqual(await captains(), ['Leo', 'Kim', 'Sam'])

  await edit(3, [])
  assert.deepEqual(await captains(), [])

  const [entry] = await database.auditEntry.findMany({ where: { action: 'updateTournament' }, orderBy: { id: 'asc' } })
  const [leo, kim, sam] = players
  assert.deepEqual((entry?.after as { captainIds?: number[] } | undefined)?.captainIds, [leo?.id, kim?.id, sam?.id])
  assert.doesNotMatch(JSON.stringify([entry?.before, entry?.after]), /Leo|Kim|Anja|Sam/)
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

test('a new tournament is announced once, with what is known of it and the link to its page', async () => {
  const { add, posts, reports } = await build()

  const { id, teamTold } = await add({ surface: 'sand', applyBy: '2027-05-31' }, false)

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

test('the post links the city to the map when the link is known', async () => {
  const { add, posts, only } = await build()
  assert.equal((await only()).details.locationUrl, null)

  await add({ locationUrl: 'https://maps.app.goo.gl/abc' })

  assert.ok(posts[0]?.includes('<a href="https://maps.app.goo.gl/abc">Berlin</a>'))
})

test('the post escapes what people typed', async () => {
  const { add, posts } = await build()

  await add({ name: '<b>Cup</b> & co', location: 'a < b' })

  assert.ok(posts[0]?.includes('&lt;b&gt;Cup&lt;/b&gt; &amp; co'))
  assert.ok(posts[0]?.includes('a &lt; b'))
})

test('a first day in the past is refused, and nothing saved or posted; today is fine', async () => {
  const { add, posts, list } = await build()
  const before = (await list()).length

  await assert.rejects(add({ startDate: '2027-02-28', endDate: '2027-03-02' }), refusedWith(/past/))
  assert.equal((await list()).length, before)
  assert.deepEqual(posts, [])

  await add({ startDate: '2027-03-01', endDate: '2027-03-01' })
  assert.equal((await list()).length, before + 1)
})

test('a tournament that started can still be edited, but neither its first nor its last day moves to the past', async () => {
  const { api, id, only } = await build()
  const edit = (baseVersion: number, change: object) => call(api.updateTournament, { id, baseVersion, details: { ...CUP, ...change } }, as(LEO))

  await assert.rejects(edit(1, { startDate: '2027-02-28' }), refusedWith(/past/))

  mock.timers.setTime(new Date(2027, 6, 4, 10).getTime())
  await edit(1, { teamFee: 200 })
  assert.equal((await only()).details.teamFee, 200)
  await assert.rejects(edit(2, { startDate: '2027-07-02' }), refusedWith(/first day.*past/))
  await assert.rejects(edit(2, { endDate: '2027-07-03' }), refusedWith(/last day.*past/))
})

test('nothing is posted without a tournament chat', async () => {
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

// The clock starts on 1 March 2027
const DEADLINE = '2027-05-31'
const march = (day: number) => new Date(2027, 2, day, 10)
const may = (day: number) => new Date(2027, 4, day, 10)

test('the team is reminded once, a week before the deadline, of who applies and who can play', async () => {
  const { addUnposted, answer, posts, checkDaily } = await build()
  const { id } = await addUnposted({ name: 'Goose & Cup', applyBy: DEADLINE })
  await answer(LEO, { id, availability: 'in', matching: 'mmp' })
  await answer(KIM, { id, availability: 'maybe', matching: 'fmp' })

  await checkDaily(march(2), may(23))
  assert.equal(posts.length, 0)
  await checkDaily(may(24), may(24))

  assert.equal(posts.length, 1)
  for (const part of ['Goose &amp; Cup', '7 days', 'May 31', 'Leo', 'FMP: 0 joining, 1 maybe', 'MMP: 1 joining, 0 maybe', `href="https://panel.example/tournaments/${id}"`]) assert.ok(posts[0]?.includes(part), part)
  await checkDaily(may(25), new Date(2027, 5, 10, 10))
  assert.equal(posts.length, 1)
})

test('a reminder missed while the bot was down goes out at the next check, the deadline\'s own day included, never after', async () => {
  const { addUnposted, posts, checkDaily } = await build()
  await addUnposted({ name: 'Late', applyBy: DEADLINE })
  await addUnposted({ name: 'Over', applyBy: '2027-05-30' })

  await checkDaily(may(31), may(31))

  assert.equal(posts.length, 1)
  assert.match(posts.join(), /Late: last day/)
})

test('nobody is reminded of a tournament applied for, cancelled, or without a known deadline', async () => {
  const { api, addUnposted, posts, checkDaily } = await build()
  for (const status of ['applied', 'cancelled'] as const) {
    const { id } = await addUnposted({ applyBy: DEADLINE })
    await call(api.setTournamentStatus, { id, status }, as(LEO))
  }

  await checkDaily(may(20), may(31))

  assert.deepEqual(posts, [])
})

test('a deadline moved later is reminded of again, a week before the new one', async () => {
  const { api, addUnposted, posts, checkDaily } = await build()
  const { id } = await addUnposted({ applyBy: DEADLINE })
  await checkDaily(may(24), may(26))
  await call(api.updateTournament, { id, baseVersion: 1, details: { ...CUP, applyBy: '2027-06-20' } }, as(LEO))

  await checkDaily(may(27), new Date(2027, 5, 12, 10))
  assert.equal(posts.length, 1)
  await checkDaily(new Date(2027, 5, 13, 10), new Date(2027, 5, 20, 10))

  assert.equal(posts.length, 2)
  assert.match(posts[1] ?? '', /Jun 20/)
})

test('a tournament added within a week of its deadline has no reminder, its own post said it; a deadline learnt that late has one', async () => {
  const { api, add, posts, checkDaily, id } = await build()
  await add({ name: 'Added late', applyBy: '2027-03-06' })
  assert.equal(posts.length, 1)
  await checkDaily(march(2), march(3))
  assert.equal(posts.length, 1)

  await call(api.updateTournament, { id, baseVersion: 1, details: { ...CUP, applyBy: '2027-03-06' } }, as(LEO))
  await checkDaily(march(4), march(6))

  assert.equal(posts.length, 2)
  assert.match(posts[1] ?? '', /Cup: 2 days left/)
})

test('a reminder that fails is told to the operators, keeps no other one back, and is tried again the next day', async () => {
  const { addUnposted, posts, reports, chatIs, checkDaily } = await build('down')
  await addUnposted({ name: 'First', applyBy: DEADLINE })
  await addUnposted({ name: 'Second', applyBy: DEADLINE })
  await checkDaily(may(24), may(24))
  assert.equal(reports.length, 2)
  assert.ok(reports[0]?.includes('First') && reports[1]?.includes('Second'))

  chatIs('up')
  await checkDaily(may(25), may(26))

  assert.equal(posts.length, 2)
})

test('the reminder goes out as many days ahead as the settings say, and not at all when it is off', async () => {
  const { addUnposted, posts, checkDaily, settings } = await build()
  await addUnposted({ applyBy: DEADLINE })
  settings.reminderDaysBefore = 3
  settings.deadlineReminderEnabled = false
  await checkDaily(may(20), may(29))
  assert.equal(posts.length, 0)

  settings.deadlineReminderEnabled = true
  await checkDaily(may(27), may(27))
  assert.equal(posts.length, 0)
  await checkDaily(may(28), may(29))
  assert.equal(posts.length, 1)
})

test('with the posts off, a new tournament is saved without a post, nor a reminder', async () => {
  const { add, posts, checkDaily, settings } = await build()
  settings.postsEnabled = false

  assert.equal((await add({ applyBy: DEADLINE })).teamTold, 'notTold')
  await checkDaily(may(20), may(31))

  assert.deepEqual(posts, [])
})

test('without a tournament chat, no reminder and no error', async () => {
  const { add, posts, reports, checkDaily } = await build('none')
  await add({ applyBy: DEADLINE })

  await checkDaily(may(24), may(31))

  assert.deepEqual([posts, reports], [[], []])
})

test('a reminder replies to the post about its tournament; without one, it is a message of its own', async () => {
  const { add, addUnposted, posts, repliesTo, checkDaily } = await build()
  await addUnposted({ name: 'Unposted', applyBy: DEADLINE })
  await add({ name: 'Other' })
  await add({ name: 'Posted', applyBy: DEADLINE })
  assert.deepEqual(repliesTo, [undefined, undefined])

  await checkDaily(may(24), may(24))

  const reminders = posts.slice(2).map((text, index) => [/Unposted|Posted/.exec(text)?.[0], repliesTo[index + 2]])
  assert.deepEqual(new Map(reminders as Array<[string, number | undefined]>), new Map([['Unposted', undefined], ['Posted', FIRST_POST_ID + 1]]))
})

test('a live post says what the tournament is and where the application stands, then who answered what, without their notes', async () => {
  const { add, posts, edits, answer, api } = await build()
  const { id } = await add({ name: 'A & B', applyBy: DEADLINE })
  for (const part of ['A &amp; B', 'Berlin', 'Leo', 'Not applied yet', 'May 31']) assert.ok(posts[0]?.includes(part), part)
  assert.equal(posts.length, 1)

  await answer(LEO, { id, availability: 'in', matching: 'mmp', note: 'knee hurts' })
  await call(api.addPickup, { id, name: '<Anja>', availability: 'maybe', matching: 'fmp' }, as(LEO))
  await call(api.setTournamentStatus, { id, status: 'confirmed' }, as(LEO))
  await advance(REWRITE_INTERVAL_MS)

  const last = edits.at(-1)
  assert.deepEqual([last?.postId, last?.totals], [FIRST_POST_ID, { in: 1, maybe: 1, out: 0 }])
  assert.match(last?.html ?? '', /Confirmed[^]*In \(1\): Leo\n.*Maybe \(1\): &lt;Anja&gt;/)
  assert.doesNotMatch(last?.html ?? '', /knee hurts|May 31/)
})

test('an answer tapped in the chat is on the panel, replaces the one before and keeps its note', async () => {
  const { add, only, api, id: other, tap, answer } = await build()
  await call(api.deleteTournament, { id: other }, as(TRAINER))
  const { id } = await add()
  await answer(LEO, { id, availability: 'in', matching: 'mmp', note: 'only Sunday' })

  await tap(LEO, id, 'maybe')

  assert.deepEqual((await only()).players.map(({ availability, matching, note, mine }) => ({ availability, matching, note, mine })), [{ availability: 'maybe', matching: 'mmp', note: 'only Sunday', mine: true }])
  await answer(LEO, { id, availability: 'out', matching: 'mmp' })
  assert.equal((await only()).players[0]?.availability, 'out')
})

test('a tap knows what someone plays as from another tournament; saying it once fills it in where it was missing', async () => {
  const { add, list, answer, tap, id } = await build()
  const { id: second } = await add({ name: 'Second' })
  const matchingIn = async (tournamentId: number) => (await list()).find(tournament => tournament.id === tournamentId)?.players[0]?.matching

  const first = await tap(KIM, id, 'in')
  assert.ok('matching' in first && first.matching === null)
  assert.deepEqual((await list())[0]?.headcount.unset, { in: 1, maybe: 0 })

  await answer(KIM, { id: second, availability: 'in', matching: 'fmp' })
  assert.equal(await matchingIn(id), 'fmp')

  const { id: third } = await add({ name: 'Third' })
  const known = await tap(KIM, third, 'maybe')
  assert.ok('matching' in known && known.matching === 'fmp')
})

test('answering without saying what one plays as forgets it nowhere else', async () => {
  const { add, list, answer, id } = await build()
  const { id: second } = await add()
  await answer(LEO, { id, availability: 'in', matching: 'mmp' })

  await answer(LEO, { id: second, availability: 'out' })

  assert.equal((await list()).find(tournament => tournament.id === id)?.players[0]?.matching, 'mmp')
})

test('many answers at once are few edits, and the last one shows them all', async () => {
  const { add, tap, edits } = await build()
  const { id } = await add()
  for (let voter = 0; voter < 10; voter++) await tap({ ...KIM, telegramId: String(100 + voter) }, id, 'in')
  await settle()
  assert.equal(edits.length, 1)

  await advance(REWRITE_INTERVAL_MS)

  assert.equal(edits.length, 2)
  assert.equal(edits.at(-1)?.totals?.in, 10)
})

test('an announcement without buttons is never rewritten, and has no list of answers', async () => {
  const { posts, edits, add, answer } = await build()
  const { id, teamTold } = await add({}, false)
  assert.deepEqual([teamTold, posts.length], ['told', 1])

  await answer(LEO, { id, availability: 'out' })
  await advance(REWRITE_INTERVAL_MS)

  assert.deepEqual(edits, [])
})

test('the live post of a deleted tournament says so and loses its buttons; a tap on it, or once it is over, is refused', async () => {
  const { api, add, tap, edits, id: over } = await build()
  const { id } = await add({ name: 'Gone' })
  await call(api.deleteTournament, { id }, as(TRAINER))
  await settle()

  assert.equal(edits.at(-1)?.totals, undefined)
  assert.match(edits.at(-1)?.html ?? '', /Gone: deleted/)
  assert.ok('refused' in await tap(LEO, id, 'in'))
  mock.timers.setTime(new Date(2027, 6, 5, 10).getTime())
  assert.ok('refused' in await tap(LEO, over, 'in'))
})

test('an answer is saved while Telegram is down, and the next start brings the posts of the tournaments ahead up to date, not the past ones', async () => {
  const { database, add, tap, list, edits, chatIs, useCases } = await build()
  const { id } = await add()
  const { id: past } = await add({ name: 'Past' })
  await database.tournament.update({ where: { id: past }, data: { startDate: '2027-02-06', endDate: '2027-02-07' } })
  chatIs('down')
  await tap(LEO, id, 'in')
  await advance(REWRITE_INTERVAL_MS)
  assert.equal((await list()).find(tournament => tournament.id === id)?.players.length, 1)
  assert.equal(edits.length, 0)

  chatIs('up')
  await useCases.catchUpLivePosts(new Date())
  await advance(REWRITE_INTERVAL_MS)

  assert.deepEqual(edits.map(({ tournamentId, totals }) => [tournamentId, totals?.in]), [[id, 1]])
})

test('the posts sent before live posts existed become live at the next start, a tournament without one gets none', async () => {
  const { database, addUnposted, edits, useCases } = await build()
  const { id } = await addUnposted({ name: 'Posted before' })
  await database.tournament.updateMany({ data: { postId: null } })
  await database.tournament.update({ where: { id }, data: { postId: 42 } })
  const upgrade = readFileSync('prisma/migrations/20261222090000_tournament_live_post/migration.sql', 'utf8').split(/;\s*$/m).find(statement => statement.includes('UPDATE'))
  await database.$executeRawUnsafe(upgrade ?? '')

  await useCases.catchUpLivePosts(new Date())
  await advance(REWRITE_INTERVAL_MS)

  assert.deepEqual(edits.map(({ postId, tournamentId }) => [postId, tournamentId]), [[42, id]])
})

test('the migration of fees to euros keeps each one, as a number or else in the notes', () => {
  const database = new DatabaseSync(':memory:')
  database.exec('CREATE TABLE "Tournament" ("id" INTEGER PRIMARY KEY, "teamFee" TEXT, "playerFee" TEXT, "notes" TEXT)')
  const add = database.prepare('INSERT INTO "Tournament" ("teamFee", "playerFee", "notes") VALUES (?, ?, ?)')
  add.run('80', '12,50 €', 'Party')
  add.run('200€', null, null)
  add.run('1400 PLN', '1.200', 'Party')
  add.run('35€ with food', ' ', null)

  database.exec(readFileSync('prisma/migrations/20261222230000_tournament_fees_in_euros/migration.sql', 'utf8'))

  const rows = database.prepare('SELECT "teamFee", "playerFee", "notes" FROM "Tournament" ORDER BY "id"').all()
  assert.deepEqual(rows.map(({ teamFee, playerFee, notes }) => [teamFee, playerFee, notes]), [
    [80, 12.5, 'Party'],
    [200, null, null],
    [null, null, 'Party\nTeam fee: 1400 PLN\nPlayer fee: 1.200'],
    [null, null, 'Team fee: 35€ with food']
  ])
})

test('a live post is pinned until its tournament is over, an announcement never', async () => {
  const { add, pins, useCases } = await build()
  await add({ startDate: '2027-03-06', endDate: '2027-03-06' })
  await add({}, false)
  assert.deepEqual(pins, [[FIRST_POST_ID, 'pinned']])

  await useCases.checkPins(new Date(2027, 2, 6, 10))
  assert.equal(pins.length, 1)
  await useCases.checkPins(new Date(2027, 2, 7, 10))
  await useCases.checkPins(new Date(2027, 2, 8, 10))

  assert.deepEqual(pins, [[FIRST_POST_ID, 'pinned'], [FIRST_POST_ID, 'unpinned']])
})

test('a post is unpinned when the team does not play or the tournament is deleted, and pinned again when it plays after all', async () => {
  const { api, add, pins } = await build()
  const { id } = await add()
  for (const status of ['applied', 'notAccepted', 'confirmed'] as const) {
    await call(api.setTournamentStatus, { id, status }, as(LEO))
    await settle()
  }
  assert.deepEqual(pins.map(([, state]) => state), ['pinned', 'unpinned', 'pinned'])

  await call(api.deleteTournament, { id }, as(TRAINER))
  await settle()

  assert.equal(pins.at(-1)?.[1], 'unpinned')
})

test('a post the bot may not pin is posted all the same, told to the operators once, and pinned once it may', async () => {
  const { add, pins, pinsAllowed, reports, useCases } = await build()
  pinsAllowed(false)

  assert.equal((await add()).teamTold, 'told')
  await useCases.checkPins(new Date())
  assert.equal(reports.length, 1)
  assert.match(reports[0] ?? '', /pin/)

  pinsAllowed(true)
  await useCases.checkPins(new Date())
  assert.deepEqual(pins, [[FIRST_POST_ID, 'pinned']])
})

test('a post is unpinned before it is rewritten, else Telegram apps go on showing it pinned', async () => {
  const { api, add, done } = await build()
  const { id } = await add()
  const { id: deleted } = await add()
  done.length = 0

  await call(api.setTournamentStatus, { id, status: 'cancelled' }, as(LEO))
  await settle()
  assert.deepEqual(done, ['unpinned', 'rewritten'])

  await advance(REWRITE_INTERVAL_MS)
  await call(api.deleteTournament, { id: deleted }, as(TRAINER))
  await settle()
  assert.deepEqual(done, ['unpinned', 'rewritten', 'unpinned', 'rewritten'])
})
