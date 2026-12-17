import './helpers/testEnv'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { type contract, tournamentSchema } from '#adapters/api/contract'
import { tournamentProcedures } from '#adapters/api/tournaments'
import { auditLog } from '#adapters/db/auditLog'
import { tournamentRows } from '#adapters/db/tournaments'
import { type PanelUser } from '#panel/domain/access'
import { tournaments } from '#tournament/application/tournaments'
import { type Player, headcount } from '#tournament/domain/tournament'
import { type InferContractRouterInputs } from '@orpc/contract'
import { type ORPCError, call } from '@orpc/server'
import { migratedDatabase } from './helpers/database'

const CUP = { name: 'Cup', startDate: '2027-07-03', endDate: '2027-07-04', location: 'Berlin' }
const LEO: PanelUser = { telegramId: '11', name: 'Leo', role: 'user' }
const KIM: PanelUser = { telegramId: '12', name: 'Kim', role: 'user' }
const TRAINER: PanelUser = { telegramId: '13', name: 'Sam', role: 'trainer' }
const GUEST: PanelUser = { telegramId: 'guest', name: 'Visitor', role: 'guest' }

const as = (user: PanelUser) => ({ context: { authentication: { user } } })
const refusedWith = (why: RegExp) => (error: ORPCError<string, unknown>) => error.code === 'BAD_REQUEST' && why.test(error.message)

const build = async () => {
  const database = await migratedDatabase()
  const api = tournamentProcedures({ tournaments: tournaments({ store: tournamentRows(database), record: auditLog(database) }) })
  const list = async (user = LEO) => await call(api.tournaments, undefined, as(user))
  const only = async (user = LEO) => {
    const [tournament, ...others] = await list(user)
    assert.ok(tournament)
    assert.equal(others.length, 0)
    return tournament
  }
  const answer = async (user: PanelUser, input: InferContractRouterInputs<typeof contract>['setAvailability']) => await call(api.setAvailability, input, as(user))
  const { id } = await call(api.addTournament, CUP, as(LEO))
  const actions = async () => (await database.auditEntry.findMany({ orderBy: { id: 'asc' } })).map(({ action }) => action)
  return { api, database, list, only, answer, id, actions }
}

const player = (availability: Player['availability'], matching: Player['matching']): Player => ({ id: 0, name: 'Kim', telegramId: null, addedBy: null, note: null, availability, matching })

test('the headcount splits who is in and who may be by matching, and counts together who cannot join', () => {
  const players = [player('in', 'fmp'), player('in', 'mmp'), player('in', 'mmp'), player('maybe', 'fmp'), player('out', 'fmp'), player('out', null)]

  assert.deepEqual(headcount(players), { fmp: { in: 1, maybe: 1 }, mmp: { in: 2, maybe: 0 }, out: 2 })
})

test('a tournament needs only its name, days and place; it starts as not applied, what is left out is not known yet', async () => {
  const { only } = await build()

  const { details, status, players } = await only()

  assert.equal(status, 'notApplied')
  assert.deepEqual(players, [])
  assert.deepEqual({ name: details.name, startDate: details.startDate, division: details.division, applyBy: details.applyBy }, { name: 'Cup', startDate: '2027-07-03', division: null, applyBy: null })
})

test('the list goes from the soonest to the latest, whatever the order they were added in', async () => {
  const { api, list } = await build()
  await call(api.addTournament, { ...CUP, name: 'Earlier', startDate: '2027-03-06', endDate: '2027-03-07' }, as(LEO))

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
